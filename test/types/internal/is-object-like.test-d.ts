import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { isObjectLike } from '#lonad/internal/is-object-like';

describe('isObjectLike', () => {
  it('narrows unknown to object', () => {
    const value: unknown = {};

    if (isObjectLike(value)) {
      expectTypeOf(value).toEqualTypeOf<object>();
    }
  });

  it('takes exactly one unknown argument', () => {
    expectTypeOf(isObjectLike).parameters.toEqualTypeOf<[value: unknown]>();

    // @ts-expect-error isObjectLike takes exactly one argument
    isObjectLike();
  });
});
