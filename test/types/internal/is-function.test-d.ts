import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';

function sample(): number {
  return 1;
}

describe('isFunction', () => {
  it('narrows unknown to a function', () => {
    const value: unknown = sample;

    if (isFunction(value)) {
      expectTypeOf(value).toEqualTypeOf<(...parameters: never[]) => unknown>();
    }
  });

  it('narrows a union to its function member', () => {
    const value = (() => 1) as number | (() => number);

    if (isFunction(value)) {
      expectTypeOf(value).toEqualTypeOf<() => number>();
    } else {
      expectTypeOf(value).toEqualTypeOf<number>();
    }
  });

  it('takes exactly one unknown argument', () => {
    expectTypeOf(isFunction).parameters.toEqualTypeOf<[value: unknown]>();

    // @ts-expect-error isFunction takes exactly one argument
    isFunction();
  });
});
