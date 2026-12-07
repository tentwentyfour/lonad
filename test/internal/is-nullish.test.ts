import {
  describe,
  expect,
  it,
} from 'vitest';

import { isNullish } from '#lonad/internal/is-nullish';

describe('isNullish', () => {
  it('accepts null', () => {
    expect(isNullish(null)).toBe(true);
  });

  it('accepts undefined', () => {
    expect(isNullish(undefined)).toBe(true);
  });

  it.each([
    0,
    '',
    false,
    Number.NaN,
    [],
    {},
  ])('rejects the non-nullish value %s', (value) => {
    expect(isNullish(value)).toBe(false);
  });
});
