export type Random = () => number;

export type Arbitrary<T> = (random: Random) => T;

export interface SampleOptions {
  count: number;
  seed: number;
}

export const DEFAULT_SEED = 1024;
export const DEFAULT_SAMPLE_COUNT = 200;

const MULBERRY32_INCREMENT = 0x6d2b79f5;
const MULBERRY32_FIRST_SHIFT = 15;
const MULBERRY32_SECOND_SHIFT = 7;
const MULBERRY32_THIRD_SHIFT = 14;
const MULBERRY32_ODD_MASK = 1;
const MULBERRY32_SECOND_MASK = 61;
const UNSIGNED_SHIFT = 0;
const UINT32_RANGE = 2 ** 32;
const SMALL_INTEGER_LIMIT = 1000;
const MAX_STRING_LENGTH = 8;
const FIRST_PRINTABLE_CHAR_CODE = 32;
const LAST_PRINTABLE_CHAR_CODE = 126;
const EDGE_VALUES: readonly [unknown, ...unknown[]] = [
  null,
  undefined,
  0,
  -0,
  '',
  false,
  Number.NaN,
  Number.POSITIVE_INFINITY,
];

/**
 * Builds a seeded pseudo-random number generator (mulberry32), so that every test run sees the same sequence.
 *
 * @param seed - The 32-bit seed of the sequence.
 * @returns A function that returns the next number of the sequence, in `[0, 1)`.
 * @example
 * const random = buildRandom(DEFAULT_SEED);
 * random(); // always the same first value for this seed
 */
export function buildRandom(seed: number): Random {
  let state = seed;

  return function getNextRandom(): number {
    state = (state + MULBERRY32_INCREMENT) | UNSIGNED_SHIFT;

    let mixed = Math.imul(
      state ^ (state >>> MULBERRY32_FIRST_SHIFT),
      MULBERRY32_ODD_MASK | state,
    );
    mixed ^= mixed + Math.imul(
      mixed ^ (mixed >>> MULBERRY32_SECOND_SHIFT),
      MULBERRY32_SECOND_MASK | mixed,
    );

    return ((mixed ^ (mixed >>> MULBERRY32_THIRD_SHIFT)) >>> UNSIGNED_SHIFT) / UINT32_RANGE;
  };
}

/**
 * Builds an arbitrary that generates integers between two bounds, both included.
 *
 * @param min - The smallest integer to generate.
 * @param max - The largest integer to generate.
 * @returns An arbitrary of integers in `[min, max]`.
 */
export function buildIntegerArbitrary(min: number, max: number): Arbitrary<number> {
  return function generateInteger(random: Random): number {
    return min + Math.floor(random() * (max - min + 1));
  };
}

/**
 * Builds an arbitrary that picks one of the given values.
 *
 * @param values - The values to pick from, at least one.
 * @returns An arbitrary of the given values.
 * @note Picks by position instead of by indexed access, so that `undefined` and `null` elements are returned as they are.
 */
export function buildElementArbitrary<T>(values: readonly [T, ...T[]]): Arbitrary<T> {
  const generateIndex = buildIntegerArbitrary(0, values.length - 1);

  return function generateElement(random: Random): T {
    const pickedIndex = generateIndex(random);

    return values.reduce(
      (picked, value, index) => index === pickedIndex
        ? value
        : picked,
      values[0],
    );
  };
}

/**
 * Builds an arbitrary that generates short strings of printable ASCII characters, the empty string included.
 *
 * @returns An arbitrary of strings.
 */
export function buildStringArbitrary(): Arbitrary<string> {
  const generateLength = buildIntegerArbitrary(0, MAX_STRING_LENGTH);
  const generateCharCode = buildIntegerArbitrary(FIRST_PRINTABLE_CHAR_CODE, LAST_PRINTABLE_CHAR_CODE);

  return function generateString(random: Random): string {
    const charCodes = Array.from(
      { length: generateLength(random) },
      () => generateCharCode(random),
    );

    return String.fromCharCode(...charCodes);
  };
}

/**
 * Builds an arbitrary that generates values of mixed kinds: edge values (nullish, falsy, `NaN`), integers, strings, arrays and objects.
 *
 * @returns An arbitrary of unknown values.
 * @note Nullish and falsy values are included on purpose: the monad laws have to hold for them too.
 */
export function buildValueArbitrary(): Arbitrary<unknown> {
  const generateInteger = buildIntegerArbitrary(-SMALL_INTEGER_LIMIT, SMALL_INTEGER_LIMIT);
  const generateString = buildStringArbitrary();
  const generators: [Arbitrary<unknown>, ...Arbitrary<unknown>[]] = [
    buildElementArbitrary(EDGE_VALUES),
    generateInteger,
    generateString,
    (random) => [
      generateInteger(random),
      generateString(random),
    ],
    (random) => ({
      count: generateInteger(random),
      label: generateString(random),
    }),
  ];
  const generateGenerator = buildElementArbitrary(generators);

  return function generateValue(random: Random): unknown {
    return generateGenerator(random)(random);
  };
}

/**
 * Generates a reproducible list of values from an arbitrary.
 *
 * @param arbitrary - The arbitrary to generate the values with.
 * @param options - The number of values and the seed of the sequence.
 * @returns The generated values, identical for identical options.
 * @example
 * const integers = getSamples(buildIntegerArbitrary(0, 9), {
 *   count: DEFAULT_SAMPLE_COUNT,
 *   seed: DEFAULT_SEED,
 * });
 */
export function getSamples<T>(arbitrary: Arbitrary<T>, options: SampleOptions): T[] {
  const random = buildRandom(options.seed);

  return Array.from(
    { length: options.count },
    () => arbitrary(random),
  );
}
