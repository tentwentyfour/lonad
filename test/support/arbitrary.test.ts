import {
  describe,
  expect,
  it,
} from 'vitest';

import { isObjectLike } from '#lonad/internal/is-object-like';
import {
  buildElementArbitrary,
  buildIntegerArbitrary,
  buildRandom,
  buildStringArbitrary,
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from './arbitrary.ts';

const OTHER_SEED = 2048;
const MIN_INTEGER = -3;
const MAX_INTEGER = 3;
const MAX_STRING_LENGTH = 8;

describe('buildRandom', () => {
  it('returns the same sequence for the same seed', () => {
    const first = buildRandom(DEFAULT_SEED);
    const second = buildRandom(DEFAULT_SEED);

    for (let index = 0; index < DEFAULT_SAMPLE_COUNT; index += 1) {
      expect(first()).toBe(second());
    }
  });

  it('returns a different sequence for a different seed', () => {
    const first = buildRandom(DEFAULT_SEED);
    const second = buildRandom(OTHER_SEED);

    expect(first()).not.toBe(second());
  });

  it('returns numbers in [0, 1)', () => {
    const random = buildRandom(DEFAULT_SEED);

    for (let index = 0; index < DEFAULT_SAMPLE_COUNT; index += 1) {
      const value = random();

      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThan(1);
    }
  });
});

describe('buildIntegerArbitrary', () => {
  it('generates every integer between both bounds, and nothing else', () => {
    const samples = getSamples(buildIntegerArbitrary(MIN_INTEGER, MAX_INTEGER), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(new Set(samples)).toEqual(new Set([-3, -2, -1, 0, 1, 2, 3]));
  });
});

describe('buildElementArbitrary', () => {
  it('returns nullish elements as they are', () => {
    const samples = getSamples(buildElementArbitrary([null, undefined]), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(new Set(samples)).toEqual(new Set([null, undefined]));
  });
});

describe('buildStringArbitrary', () => {
  it('generates printable strings, the empty string included', () => {
    const samples = getSamples(buildStringArbitrary(), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(samples).toContain('');

    for (const sample of samples) {
      expect(sample.length).toBeLessThanOrEqual(MAX_STRING_LENGTH);
      expect(sample).toMatch(/^[ -~]*$/u);
    }
  });
});

describe('buildValueArbitrary', () => {
  it('generates the nullish and falsy edge values', () => {
    const samples = getSamples(buildValueArbitrary(), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(samples).toContain(null);
    expect(samples).toContain(undefined);
    expect(samples).toContain(false);
    expect(samples.some((sample) => Number.isNaN(sample))).toBe(true);
  });

  it('generates arrays and objects', () => {
    const samples = getSamples(buildValueArbitrary(), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(samples.some((sample) => Array.isArray(sample))).toBe(true);
    expect(samples.some((sample) => isObjectLike(sample) && !Array.isArray(sample))).toBe(true);
  });
});

describe('getSamples', () => {
  it('returns identical samples for identical options', () => {
    const options = {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    };

    const first = getSamples(buildValueArbitrary(), options);
    const second = getSamples(buildValueArbitrary(), options);

    expect(first).toEqual(second);
  });

  it('returns as many samples as requested', () => {
    const samples = getSamples(buildValueArbitrary(), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    expect(samples).toHaveLength(DEFAULT_SAMPLE_COUNT);
  });
});
