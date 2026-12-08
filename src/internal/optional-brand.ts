import { isObjectLike } from './is-object-like.ts';

export const OPTIONAL_BRAND: unique symbol = Symbol.for('lonad.optional');

export interface BrandedOptional {
  toJSON(): {
    kind: 'some';
    value: unknown;
  } | {
    kind: 'none';
  };
}

/**
 * Marks every instance of a class as an Optional, so that Result code can recognise Optionals without importing them.
 *
 * @param prototype - The prototype of the Optional core class.
 * @note Optional imports Result (`okOr`), so Result cannot import Optional back without an import cycle.
 * @internal
 */
export function brandOptional(prototype: object): void {
  Object.defineProperty(prototype, OPTIONAL_BRAND, {
    value: true,
  });
}

/**
 * Checks whether a value is a settled Optional.
 *
 * @param value - The value to check.
 * @returns `true` for a `Some` or `None`.
 * @internal
 */
export function isBrandedOptional(value: unknown): value is BrandedOptional {
  return isObjectLike(value) && OPTIONAL_BRAND in value;
}
