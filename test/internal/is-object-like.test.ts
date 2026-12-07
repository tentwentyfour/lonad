import {
  describe,
  expect,
  it,
} from 'vitest';

import { isObjectLike } from '#lonad/internal/is-object-like';

describe('isObjectLike', () => {
  it.each([
    {},
    [],
    new Date(0),
    Object.create(null),
    () => undefined,
    Map,
  ])('accepts the object or function %#', (value: unknown) => {
    expect(isObjectLike(value)).toBe(true);
  });

  it.each([
    null,
    undefined,
    0,
    '',
    'text',
    false,
    Symbol('symbol'),
    0n,
  ])('rejects the primitive %s', (value: unknown) => {
    expect(isObjectLike(value)).toBe(false);
  });
});
