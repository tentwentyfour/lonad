import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import {
  isNoneError,
  NoneError,
} from '#lonad/internal/none-error';

declare const errorOrText: NoneError | string;

describe('NoneError', () => {
  it('is an Error', () => {
    expectTypeOf(new NoneError()).toExtend<Error>();
  });

  it('takes an optional message', () => {
    expectTypeOf(new NoneError()).toEqualTypeOf<NoneError>();
    expectTypeOf(new NoneError('no user')).toEqualTypeOf<NoneError>();

    // @ts-expect-error the message is a string
    const invalid = new NoneError(1);

    expectTypeOf(invalid).toEqualTypeOf<NoneError>();
  });
});

describe('isNoneError', () => {
  it('narrows unknown to a NoneError', () => {
    const value: unknown = new NoneError();

    if (isNoneError(value)) {
      expectTypeOf(value).toEqualTypeOf<NoneError>();
    }
  });

  it('narrows a union', () => {
    if (isNoneError(errorOrText)) {
      expectTypeOf(errorOrText).toEqualTypeOf<NoneError>();
    } else {
      expectTypeOf(errorOrText).toEqualTypeOf<string>();
    }
  });
});
