import {
  describe,
  expect,
  it,
} from 'vitest';

import { isAsyncFunction } from '#lonad/internal/is-async-function';

async function loadValue(): Promise<number> {
  return Promise.resolve(1);
}

function returnPromise(): Promise<number> {
  return Promise.resolve(1);
}

describe('isAsyncFunction', () => {
  it('accepts an async function declaration', () => {
    expect(isAsyncFunction(loadValue)).toBe(true);
  });

  it('accepts an async arrow function', () => {
    expect(isAsyncFunction(async () => Promise.resolve(1))).toBe(true);
  });

  it('accepts a bound async function', () => {
    expect(isAsyncFunction(loadValue.bind(null))).toBe(true);
  });

  it('rejects a plain function that returns a promise', () => {
    expect(isAsyncFunction(returnPromise)).toBe(false);
    expect(isAsyncFunction(() => Promise.resolve(1))).toBe(false);
  });

  it.each([
    null,
    undefined,
    0,
    '',
    {},
    Promise.resolve(1),
  ])('rejects the non-function value %s', (value) => {
    expect(isAsyncFunction(value)).toBe(false);
  });
});
