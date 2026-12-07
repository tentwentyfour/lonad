import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { isAsyncFunction } from '#lonad/internal/is-async-function';

describe('isAsyncFunction', () => {
  it('takes one unknown argument and returns a boolean without narrowing', () => {
    expectTypeOf(isAsyncFunction).parameters.toEqualTypeOf<[value: unknown]>();
    expectTypeOf(isAsyncFunction).returns.toEqualTypeOf<boolean>();
  });
});
