import {
  describe,
  expect,
  it,
} from 'vitest';

import { isPromiseLike } from '#lonad/internal/is-promise-like';

describe('isPromiseLike', () => {
  it('accepts a native promise', () => {
    expect(isPromiseLike(Promise.resolve(1))).toBe(true);
  });

  it('accepts a plain object thenable', () => {
    const thenable = {
      then: (): void => undefined,
    };

    expect(isPromiseLike(thenable)).toBe(true);
  });

  it('accepts a function with a then method', () => {
    const thenableFunction = Object.assign(
      (): void => undefined,
      {
        then: (): void => undefined,
      },
    );

    expect(isPromiseLike(thenableFunction)).toBe(true);
  });

  it('accepts an inherited then method', () => {
    const thenable: unknown = Object.create({
      then: (): void => undefined,
    });

    expect(isPromiseLike(thenable)).toBe(true);
  });

  it.each([
    {},
    {
      then: true,
    },
    {
      then: null,
    },
    {
      then: 'then',
    },
  ])('rejects an object without a callable then %#', (value: object) => {
    expect(isPromiseLike(value)).toBe(false);
  });

  it.each([
    null,
    undefined,
    0,
    '',
    false,
  ])('rejects the primitive %s', (value: unknown) => {
    expect(isPromiseLike(value)).toBe(false);
  });
});
