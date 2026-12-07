import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  brandOptional,
  isBrandedOptional,
  OPTIONAL_BRAND,
} from '#lonad/internal/optional-brand';
import {
  none,
  some,
} from '#lonad/optional/optional-core';
import { ok } from '#lonad/result/result-core';

describe('brandOptional', () => {
  it('marks the instances of a class as Optionals', () => {
    class Branded {
      readonly label = 'branded';
    }

    brandOptional(Branded.prototype);

    expect(isBrandedOptional(new Branded())).toBe(true);
  });

  it('adds a non-enumerable brand', () => {
    class Branded {
      readonly label = 'branded';
    }

    brandOptional(Branded.prototype);

    expect(Object.keys(Branded.prototype)).toEqual([]);
    expect(Reflect.get(Branded.prototype, OPTIONAL_BRAND)).toBe(true);
  });
});

describe('isBrandedOptional', () => {
  it('accepts a Some and None', () => {
    expect(isBrandedOptional(some(1))).toBe(true);
    expect(isBrandedOptional(none)).toBe(true);
  });

  it('accepts an awaited Optional', async () => {
    expect(isBrandedOptional(await some(1).toAsync())).toBe(true);
  });

  it.each([
    ok(1),
    {
      kind: 'some',
      value: 1,
    },
    null,
    undefined,
    1,
    'some',
  ])('rejects %s', (value) => {
    expect(isBrandedOptional(value)).toBe(false);
  });
});
