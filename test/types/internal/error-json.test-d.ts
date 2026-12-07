import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import {
  deserializeError,
  type ErrorJSON,
  serializeError,
} from '#lonad/internal/error-json';

describe('ErrorJSON', () => {
  it('has a name, a message and a stack that can be undefined', () => {
    expectTypeOf<ErrorJSON>().toEqualTypeOf<{
      name: string;
      message: string;
      stack: string | undefined;
    }>();
  });
});

describe('serializeError', () => {
  it('takes an Error and returns an ErrorJSON', () => {
    expectTypeOf(serializeError).parameters.toEqualTypeOf<[error: Error]>();
    expectTypeOf(serializeError).returns.toEqualTypeOf<ErrorJSON>();
  });

  it('rejects a value that is not an Error', () => {
    expectTypeOf(serializeError).toBeFunction();

    // @ts-expect-error a string is not an Error
    expectTypeOf(serializeError('text')).toBeObject();
  });
});

describe('deserializeError', () => {
  it('takes unknown and returns unknown', () => {
    expectTypeOf(deserializeError).parameters.toEqualTypeOf<[json: unknown]>();
    expectTypeOf(deserializeError).returns.toBeUnknown();
  });
});
