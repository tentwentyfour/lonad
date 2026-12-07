import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import {
  type BrandedOptional,
  brandOptional,
  isBrandedOptional,
} from '#lonad/internal/optional-brand';

describe('isBrandedOptional', () => {
  it('narrows unknown to a branded Optional', () => {
    const value: unknown = null;

    if (isBrandedOptional(value)) {
      expectTypeOf(value).toEqualTypeOf<BrandedOptional>();
      expectTypeOf(value.toJSON()).toEqualTypeOf<{
        kind: 'some';
        value: unknown;
      } | {
        kind: 'none';
      }>();
    }
  });
});

describe('brandOptional', () => {
  it('takes a prototype and returns nothing', () => {
    expectTypeOf(brandOptional).parameters.toEqualTypeOf<[prototype: object]>();
    expectTypeOf(brandOptional).returns.toEqualTypeOf<void>();
  });
});
