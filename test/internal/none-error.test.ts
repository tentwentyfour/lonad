import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  isNoneError,
  NoneError,
} from '#lonad/internal/none-error';
import { UnwrapError } from '#lonad/internal/unwrap-error';

describe('NoneError', () => {
  it('is an Error named NoneError', () => {
    const error = new NoneError();

    expect(error).toBeInstanceOf(Error);
    expect(error.name).toBe('NoneError');
  });

  it('has a default message', () => {
    expect(new NoneError().message).toBe('Expected a Some, got None');
  });

  it('takes a custom message', () => {
    expect(new NoneError('no user').message).toBe('no user');
  });
});

const NON_NONE_ERRORS: readonly unknown[] = [
  new Error('missing'),
  new UnwrapError('missing'),
  {
    name: 'NoneError',
    message: 'Expected a Some, got None',
  },
  'NoneError',
  null,
  undefined,
];

describe('isNoneError', () => {
  it('accepts a NoneError', () => {
    expect(isNoneError(new NoneError())).toBe(true);
  });

  it.each(NON_NONE_ERRORS)('rejects %s', (value) => {
    expect(isNoneError(value)).toBe(false);
  });
});
