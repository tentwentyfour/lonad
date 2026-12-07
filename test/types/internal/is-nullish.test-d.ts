import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { isNullish } from '#lonad/internal/is-nullish';

describe('isNullish', () => {
  it('narrows unknown to null or undefined', () => {
    const value: unknown = null;

    if (isNullish(value)) {
      expectTypeOf(value).toEqualTypeOf<null | undefined>();
    }
  });

  it('narrows a nullable union to its nullish members', () => {
    const value = 'text' as string | null | undefined;

    if (isNullish(value)) {
      expectTypeOf(value).toEqualTypeOf<null | undefined>();
    } else {
      expectTypeOf(value).toEqualTypeOf<string>();
    }
  });

  it('keeps falsy members in the else branch', () => {
    const value = 0 as number | undefined;

    if (!isNullish(value)) {
      expectTypeOf(value).toEqualTypeOf<number>();
    }
  });

  it('takes exactly one unknown argument', () => {
    expectTypeOf(isNullish).parameters.toEqualTypeOf<[value: unknown]>();

    // @ts-expect-error isNullish takes exactly one argument
    isNullish();
  });
});
