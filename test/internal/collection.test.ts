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
} from '#lonad/internal/collection';

const cause = new Error('boom');

function readNumber(member: unknown): number {
  if (typeof member !== 'number') {
    throw new TypeError('Expected a number');
  }

  return member;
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

  it('builds an empty array and an empty record for empty collections', () => {
    expect(reshape([], [])).toEqual([]);
    expect(reshape({}, [])).toEqual({});
  });
});

describe('combineMembers', () => {
  it('combines synchronously when no member is pending', () => {
    expect(combineMembers([
      1,
      2,
    ], readNumber, sum)).toBe(3);
  });

  it('combines the checked members in order', () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    expect(combineMembers([
      1,
      2,
    ], readNumber, combine)).toBe(3);
    expect(combine).toHaveBeenCalledWith([
      1,
      2,
    ]);
  });

  it('combines an empty list', () => {
    expect(combineMembers([], readNumber, sum)).toBe(0);
  });

  it('throws what expect throws when no member is pending', () => {
    expect(() => combineMembers([
      1,
      'a',
    ], readNumber, sum)).toThrow(TypeError);
  });

  it('returns a promise when a member is pending', async () => {
    const combined = combineMembers([
      1,
      Promise.resolve(2),
    ], readNumber, sum);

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
    ], readNumber, combine);

    expect(combine).toHaveBeenCalledWith([
      1,
      2,
    ]);
  });

  it('rejects with what expect throws when a member is pending', async () => {
    await expect(combineMembers([
      Promise.resolve('a'),
      1,
    ], readNumber, sum)).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects when a pending member rejects', async () => {
    await expect(combineMembers([
      1,
      Promise.reject(cause),
    ], readNumber, sum)).rejects.toBe(cause);
  });

  it('does not call combine when a pending member rejects', async () => {
    const combine = vi.fn<(settled: readonly number[]) => number>(sum);

    await expect(combineMembers([Promise.reject(cause)], readNumber, combine)).rejects.toBe(cause);
    expect(combine).not.toHaveBeenCalled();
  });
});
