import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { isPromiseLike } from '#lonad/internal/is-promise-like';

describe('isPromiseLike', () => {
  it('narrows unknown to PromiseLike', () => {
    const value: unknown = Promise.resolve(1);

    if (isPromiseLike(value)) {
      expectTypeOf(value).toEqualTypeOf<PromiseLike<unknown>>();
    }
  });

  it('narrows a union to its promise member', () => {
    const value = Promise.resolve(1) as number | Promise<number>;

    if (isPromiseLike(value)) {
      expectTypeOf(value).toEqualTypeOf<Promise<number>>();
    }
  });

  it('takes exactly one unknown argument', () => {
    expectTypeOf(isPromiseLike).parameters.toEqualTypeOf<[value: unknown]>();

    // @ts-expect-error isPromiseLike takes exactly one argument
    isPromiseLike();
  });
});
