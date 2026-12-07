import {
  describe,
  expect,
  it,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';

function returnUndefined(): void {
  return undefined;
}

describe('isFunction', () => {
  it('accepts an arrow function', () => {
    expect(isFunction(() => undefined)).toBe(true);
  });

  it('accepts a class', () => {
    expect(isFunction(class Example {
    readonly label = 'example';
  })).toBe(true);
  });

  it('accepts a bound function', () => {
    expect(isFunction(returnUndefined.bind(null))).toBe(true);
  });

  it.each([
    null,
    undefined,
    0,
    '',
    {},
    [],
    Symbol('value'),
  ])('rejects the non-function value %s', (value) => {
    expect(isFunction(value)).toBe(false);
  });
});
