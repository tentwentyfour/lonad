import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  combineMembers,
  listMembers,
  reshape,
  reshapeKept,
} from '#lonad/internal/collection';

const cause = new Error('boom');

function readNumber(member: unknown): number {
  if (typeof member !== 'number') {
    throw new TypeError('Expected a number');
  }

  return member;
}

function listUnchecked(collection: unknown): unknown {
  return Reflect.apply(listMembers, undefined, [collection]);
}

function keepGoing(): boolean {
  return false;
}

function isNegative(settled: number): boolean {
  return settled < 0;
}

function sum(settled: readonly number[]): number {
  return settled.reduce((total, current) => total + current, 0);
}

describe('listMembers', () => {
  it('lists the elements of an array in order', () => {
    expect(listMembers([
      3,
      1,
      2,
    ])).toEqual([
      3,
      1,
      2,
    ]);
  });

  it('lists the values of a record in key order', () => {
    expect(listMembers({
      second: 2,
      first: 1,
    })).toEqual([
      2,
      1,
    ]);
  });

  it('lists nothing for an empty array and an empty record', () => {
    expect(listMembers([])).toEqual([]);
    expect(listMembers({})).toEqual([]);
  });

  it('lists a hole of a sparse array as undefined', () => {
    const sparse: number[] = [1];

    sparse[2] = 3;

    expect(listMembers(sparse)).toEqual([
      1,
      undefined,
      3,
    ]);
  });

  it('lists the values of the symbol keys of a record after the others', () => {
    const key = Symbol('key');

    expect(listMembers({
      [key]: 2,
      first: 1,
    })).toEqual([
      1,
      2,
    ]);
  });

  it('skips the keys of a record that are not enumerable', () => {
    const record = Object.defineProperty({ shown: 1 }, 'hidden', {
      value: 2,
      enumerable: false,
    });

    expect(listMembers(record)).toEqual([1]);
  });

  it('throws a TypeError for an iterable that is not an array', () => {
    expect(() => listUnchecked(new Set([1]))).toThrow(TypeError);
    expect(() => listUnchecked(new Map([['key', 1]]))).toThrow(TypeError);
  });

  it('keeps undefined members', () => {
    expect(listMembers([
      undefined,
      1,
    ])).toEqual([
      undefined,
      1,
    ]);
  });
});

describe('reshape', () => {
  it('builds an array for an array', () => {
    expect(reshape([
      'a',
      'b',
    ], [
      1,
      2,
    ])).toEqual([
      1,
      2,
    ]);
  });

  it('returns a new array', () => {
    const values = [1];

    expect(reshape(['a'], values)).not.toBe(values);
  });

  it('builds a record with the same keys for a record', () => {
    const shaped = reshape({
      first: 'a',
      second: 'b',
    }, [
      1,
      2,
    ]);

    expect(shaped).toEqual({
      first: 1,
      second: 2,
    });
    expect(Object.keys(shaped)).toEqual([
      'first',
      'second',
    ]);
  });

  it('keeps the symbol keys of a record', () => {
    const key = Symbol('key');

    expect(reshape({
      first: 'a',
      [key]: 'b',
    }, [
      1,
      2,
    ])).toEqual({
      first: 1,
      [key]: 2,
    });
  });

  it('builds an empty array and an empty record for empty collections', () => {
    expect(reshape([], [])).toEqual([]);
    expect(reshape({}, [])).toEqual({});
  });
});

describe('reshapeKept', () => {
  it('keeps the values of the kept members of an array, in order', () => {
    expect(reshapeKept([
      'a',
      'b',
      'c',
    ], [
      1,
      2,
      3,
    ], [
      true,
      false,
      true,
    ])).toEqual([
      1,
      3,
    ]);
  });

  it('keeps the keys of the kept members of a record', () => {
    const key = Symbol('key');
    const shaped = reshapeKept({
      first: 'a',
      second: 'b',
      [key]: 'c',
    }, [
      1,
      2,
      3,
    ], [
      false,
      true,
      true,
    ]);

    expect(shaped).toEqual({
      second: 2,
      [key]: 3,
    });
    expect(Object.hasOwn(shaped, 'first')).toBe(false);
  });

  it('keeps nothing when no member is kept', () => {
    expect(reshapeKept(['a'], [1], [false])).toEqual([]);
    expect(reshapeKept({ first: 'a' }, [1], [false])).toEqual({});
  });
});

describe('combineMembers', () => {
  it('combines synchronously when no member is pending', () => {
    expect(combineMembers([
      1,
      2,
    ], readNumber, keepGoing, sum)).toBe(3);
  });

  it('combines the checked members in order', () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    expect(combineMembers([
      1,
      2,
    ], readNumber, keepGoing, combine)).toBe(3);
    expect(combine).toHaveBeenCalledWith([
      1,
      2,
    ]);
  });

  it('combines an empty list', () => {
    expect(combineMembers([], readNumber, keepGoing, sum)).toBe(0);
  });

  it('throws what expect throws when no member is pending', () => {
    expect(() => combineMembers([
      1,
      'a',
    ], readNumber, keepGoing, sum)).toThrow(TypeError);
  });

  it('returns a promise when a member is pending', async () => {
    const combined = combineMembers([
      1,
      Promise.resolve(2),
    ], readNumber, keepGoing, sum);

    expect(combined).toBeInstanceOf(Promise);
    expect(await combined).toBe(3);
  });

  it('keeps the member order for pending members', async () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    await combineMembers([
      new Promise<number>((resolve) => {
        setTimeout(resolve, 5, 1);
      }),
      2,
    ], readNumber, keepGoing, combine);

    expect(combine).toHaveBeenCalledWith([
      1,
      2,
    ]);
  });

  it('rejects with what expect throws when a member is pending', async () => {
    await expect(combineMembers([
      Promise.resolve('a'),
      1,
    ], readNumber, keepGoing, sum)).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects when a pending member rejects', async () => {
    await expect(combineMembers([
      1,
      Promise.reject(cause),
    ], readNumber, keepGoing, sum)).rejects.toBe(cause);
  });

  it('does not call combine when a pending member rejects', async () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    await expect(combineMembers([Promise.reject(cause)], readNumber, keepGoing, combine)).rejects.toBe(cause);
    expect(combine).not.toHaveBeenCalled();
  });

  it('stops at the first member that decides the outcome', () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    expect(combineMembers([
      1,
      -1,
      'a',
    ], readNumber, isNegative, combine)).toBe(0);
    expect(combine).toHaveBeenCalledWith([
      1,
      -1,
    ]);
  });

  it('does not wait for the members after the one that decides the outcome', async () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);
    const never = new Promise<number>(() => undefined);

    await combineMembers([
      Promise.resolve(-1),
      never,
    ], readNumber, isNegative, combine);

    expect(combine).toHaveBeenCalledWith([-1]);
  });

  it('waits for the members before the one that decides the outcome', async () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    await combineMembers([
      new Promise<number>((resolve) => {
        setTimeout(resolve, 5, 1);
      }),
      -1,
    ], readNumber, isNegative, combine);

    expect(combine).toHaveBeenCalledWith([
      1,
      -1,
    ]);
  });

  it('ignores a rejection after the outcome is decided', async () => {
    const onUnhandled = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandled);

    await expect(combineMembers([
      -1,
      Promise.reject(cause),
    ], readNumber, isNegative, sum)).resolves.toBe(-1);
    await new Promise((resolve) => {
      setTimeout(resolve, 5);
    });

    process.off('unhandledRejection', onUnhandled);
    expect(onUnhandled).not.toHaveBeenCalled();
  });
});
