import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import {
  type Collection,
  combineMembers,
  listMembers,
  type MemberOf,
  reshape,
} from '#lonad/internal/collection';

describe('Collection', () => {
  it('is a readonly array or a readonly record of members', () => {
    expectTypeOf<Collection<number>>().toEqualTypeOf<readonly number[] | Readonly<Record<string, number>>>();
  });

  it('accepts arrays, tuples and records', () => {
    expectTypeOf<number[]>().toExtend<Collection<number>>();
    expectTypeOf<readonly [number, number]>().toExtend<Collection<number>>();
    expectTypeOf<{
      first: number;
    }>().toExtend<Collection<number>>();
  });

  it('rejects a collection of another member type', () => {
    expectTypeOf<string[]>().not.toExtend<Collection<number>>();
  });
});

describe('MemberOf', () => {
  it('is the union of the elements of a tuple', () => {
    expectTypeOf<MemberOf<[number, string]>>().toEqualTypeOf<number | string>();
  });

  it('is the element of an array', () => {
    expectTypeOf<MemberOf<readonly boolean[]>>().toEqualTypeOf<boolean>();
  });

  it('is the union of the values of a record', () => {
    expectTypeOf<MemberOf<{
      first: number;
      second: string;
    }>>().toEqualTypeOf<number | string>();
  });
});

describe('listMembers', () => {
  it('takes a collection and returns readonly unknown members', () => {
    expectTypeOf(listMembers).parameters.toEqualTypeOf<[collection: Collection<unknown>]>();
    expectTypeOf(listMembers).returns.toEqualTypeOf<readonly unknown[]>();
  });
});

describe('reshape', () => {
  it('takes a collection and values, and returns an array or a record', () => {
    expectTypeOf(reshape).parameters.toEqualTypeOf<[collection: Collection<unknown>, values: readonly unknown[]]>();
    expectTypeOf(reshape).returns.toEqualTypeOf<unknown[] | Record<string, unknown>>();
  });
});

describe('combineMembers', () => {
  it('returns the output or a promise of it', () => {
    expectTypeOf(combineMembers<number, string>).returns.toEqualTypeOf<string | Promise<string>>();
  });

  it('passes the checked members to combine', () => {
    expectTypeOf(combineMembers<number, string>).parameter(2).toEqualTypeOf<(settled: readonly number[]) => string>();
  });

  it('checks one member at a time', () => {
    expectTypeOf(combineMembers<number, string>).parameter(1).toEqualTypeOf<(member: unknown) => number>();
  });
});
