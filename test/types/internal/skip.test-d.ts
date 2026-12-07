import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import { skip } from '#lonad/internal/skip';

describe('skip', () => {
  it('takes a settled object, its inputs and a settle function, and returns unknown', () => {
    expectTypeOf(skip).parameters.toEqualTypeOf<[settled: object, inputs: readonly unknown[], settle: (produced: PromiseLike<unknown>) => unknown]>();
    expectTypeOf(skip).returns.toBeUnknown();
  });

  it('rejects a primitive as the settled value', () => {
    expectTypeOf(skip).toBeCallableWith({}, [], () => undefined);

    // @ts-expect-error the settled value is an object
    skip(1, [], () => undefined);
  });
});
