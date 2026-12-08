import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { AsyncResult } from '#lonad/result/async-result';
import type { SyncResult } from '#lonad/result/result-core';

class NotFoundError extends Error {
  readonly kind = 'not-found';
}

class TimeoutError extends Error {
  readonly kind = 'timeout';
}

class ParseError extends Error {
  readonly kind = 'parse';
}

declare const chain: AsyncResult<number, string>;
declare const chainWithErrors: AsyncResult<number, NotFoundError | TimeoutError>;
declare const loadText: (value: number) => Promise<string>;
declare const measureAsync: (error: string) => Promise<number>;
declare const isPositiveAsync: (value: number) => Promise<boolean>;
declare const loadSync: (value: number) => SyncResult<string, NotFoundError>;
declare const loadAsync: (value: number) => AsyncResult<string, TimeoutError>;
declare const loadPromise: (value: number) => Promise<SyncResult<string, ParseError>>;
declare const fallbackSync: (error: string) => SyncResult<boolean, ParseError>;
declare const fallbackAsync: (error: string) => AsyncResult<boolean, TimeoutError>;
declare const mixedNumber: SyncResult<number | string, string>;
declare const maybeNumber: AsyncResult<number | string, string>;

function returnedAsPromise(value: number): Promise<SyncResult<string, TimeoutError>> {
  return loadAsync(value);
}

function isNotFound(error: NotFoundError | TimeoutError): error is NotFoundError {
  return error.kind === 'not-found';
}

function isNumber(value: number | string): value is number {
  return typeof value === 'number';
}

describe('awaiting', () => {
  it('gives a Result', async () => {
    expectTypeOf(await chain).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('is a Promise of a Result', () => {
    expectTypeOf(chain).toExtend<Promise<SyncResult<number, string>>>();
  });

  it('can be returned where a Promise of a Result is declared', () => {
    expectTypeOf(returnedAsPromise(1)).toEqualTypeOf<Promise<SyncResult<string, TimeoutError>>>();
  });

  it('defaults the error to unknown', () => {
    expectTypeOf<Awaited<AsyncResult<number>>>().toEqualTypeOf<SyncResult<number>>();
  });
});

describe('async is contagious', () => {
  it('map with a sync callback gives an AsyncResult', () => {
    expectTypeOf(chain.map((value) => String(value))).toEqualTypeOf<AsyncResult<string, string>>();
  });

  it('map with an async callback gives an AsyncResult of the awaited value', () => {
    expectTypeOf(chain.map(loadText)).toEqualTypeOf<AsyncResult<string, string>>();
  });

  it('mapErr gives an AsyncResult of the new error', () => {
    expectTypeOf(chain.mapErr((error) => error.length)).toEqualTypeOf<AsyncResult<number, number>>();
    expectTypeOf(chain.mapErr(measureAsync)).toEqualTypeOf<AsyncResult<number, number>>();
  });

  it('filter gives an AsyncResult for a sync and an async predicate', () => {
    expectTypeOf(chain.filter((value) => value > 0, () => 'rejected')).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(chain.filter(isPositiveAsync, () => new ParseError()))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('tap, tapErr and tapDefect keep the value and the error', () => {
    expectTypeOf(chain.tap((value) => value)).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(chain.tapErr(measureAsync)).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(chain.tapDefect(() => undefined)).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('recover removes the error', () => {
    expectTypeOf(chain.recover(() => 'fallback')).toEqualTypeOf<AsyncResult<number | string, never>>();
    expectTypeOf(chain.recover(() => Promise.resolve(true))).toEqualTypeOf<AsyncResult<number | boolean, never>>();
  });

  it('recoverDefect adds the recovered value', () => {
    expectTypeOf(chain.recoverDefect(() => 'fallback')).toEqualTypeOf<AsyncResult<number | string, string>>();
  });

  it('catchDefect adds the error', () => {
    expectTypeOf(chain.catchDefect(() => new ParseError())).toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('toAsync gives the same AsyncResult', () => {
    expectTypeOf(chain.toAsync()).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('chains keep the async type through every step', () => {
    const result = chain
      .map((value) => String(value))
      .flatMap(() => loadSync(1))
      .recover(() => 'fallback')
      .tap(() => undefined);

    expectTypeOf(result).toEqualTypeOf<AsyncResult<string, never>>();
  });
});

describe('error accumulation', () => {
  it('flatMap with a sync Result adds its error', () => {
    expectTypeOf(chain.flatMap(loadSync)).toEqualTypeOf<AsyncResult<string, string | NotFoundError>>();
  });

  it('flatMap with an AsyncResult adds its error', () => {
    expectTypeOf(chain.flatMap(loadAsync)).toEqualTypeOf<AsyncResult<string, string | TimeoutError>>();
  });

  it('flatMap with a Promise of a Result adds its error', () => {
    expectTypeOf(chain.flatMap(loadPromise)).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
  });

  it('accumulates the errors of consecutive flatMap calls', () => {
    expectTypeOf(chain.flatMap(loadSync).flatMap(() => loadAsync(1)).flatMap(() => loadPromise(1)))
      .toEqualTypeOf<AsyncResult<string, string | NotFoundError | TimeoutError | ParseError>>();
  });

  it('orElse replaces the error and adds the recovered value', () => {
    expectTypeOf(chain.orElse(fallbackSync)).toEqualTypeOf<AsyncResult<number | boolean, ParseError>>();
    expectTypeOf(chain.orElse(fallbackAsync)).toEqualTypeOf<AsyncResult<number | boolean, TimeoutError>>();
  });
});

describe('recoverIf', () => {
  it('removes the guarded error with a type guard', () => {
    expectTypeOf(chainWithErrors.recoverIf(isNotFound, () => 0)).toEqualTypeOf<AsyncResult<number, TimeoutError>>();
  });

  it('passes the guarded error to the handler', () => {
    void chainWithErrors.recoverIf(isNotFound, (error) => {
      expectTypeOf(error).toEqualTypeOf<NotFoundError>();

      return 0;
    });
  });

  it('keeps the error with a boolean predicate', () => {
    expectTypeOf(chainWithErrors.recoverIf((error) => error.message === '', () => 0))
      .toEqualTypeOf<AsyncResult<number, NotFoundError | TimeoutError>>();
  });

  it('adds the awaited value of an async handler', () => {
    expectTypeOf(chainWithErrors.recoverIf(isNotFound, () => Promise.resolve('fallback')))
      .toEqualTypeOf<AsyncResult<number | string, TimeoutError>>();
  });
});

describe('reject', () => {
  it('removes the type of a type guard', () => {
    expectTypeOf(maybeNumber.reject(isNumber, () => new ParseError())).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
  });

  it('keeps the value with a boolean predicate', () => {
    expectTypeOf(maybeNumber.reject((value) => value === '', () => new ParseError()))
      .toEqualTypeOf<AsyncResult<number | string, string | ParseError>>();
  });
});

describe('filter', () => {
  it('narrows the value with a type guard', () => {
    expectTypeOf(maybeNumber.filter(isNumber, () => new ParseError())).toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('keeps the value with a boolean predicate', () => {
    expectTypeOf(maybeNumber.filter((value) => value !== '', () => new ParseError()))
      .toEqualTypeOf<AsyncResult<number | string, string | ParseError>>();
  });

  it('narrows a settled Result into an AsyncResult only for an async predicate', () => {
    expectTypeOf(mixedNumber.filter(isNumber, () => new ParseError())).toEqualTypeOf<SyncResult<number, string | ParseError>>();
  });
});

describe('terminal methods', () => {
  it('unwrap gives a promise of the value', () => {
    expectTypeOf(chain.unwrap()).toEqualTypeOf<Promise<number>>();
  });

  it('unwrapErr gives a promise of the error', () => {
    expectTypeOf(chain.unwrapErr()).toEqualTypeOf<Promise<string>>();
  });

  it('unwrapOr and unwrapOrElse give a promise of the value or the fallback', () => {
    expectTypeOf(chain.unwrapOr('fallback')).toEqualTypeOf<Promise<number | 'fallback'>>();
    expectTypeOf(chain.unwrapOrElse(() => true)).toEqualTypeOf<Promise<number | boolean>>();
  });

  it('merge gives a promise of the value or the error', () => {
    expectTypeOf(chain.merge()).toEqualTypeOf<Promise<number | string>>();
  });

  it('match gives a promise of what the handlers return, awaited', () => {
    const matched = chain.match({
      ok: (value) => value > 0,
      err: async (message) => Promise.resolve(message.length),
      defect: () => 'defect' as const,
    });

    expectTypeOf(matched).toEqualTypeOf<Promise<boolean | number | 'defect'>>();
  });

  it('isOkAnd and isErrAnd give a promise of a boolean', () => {
    expectTypeOf(chain.isOkAnd((value) => value > 0)).toEqualTypeOf<Promise<boolean>>();
    expectTypeOf(chain.isErrAnd((error) => error === '')).toEqualTypeOf<Promise<boolean>>();
  });

  it('unwraps a lifted chain to a promise of the value', () => {
    expectTypeOf(chainWithErrors.map(async (value) => Promise.resolve(String(value))).unwrap()).toEqualTypeOf<Promise<string>>();
  });

  it('keeps the terminal methods of a settled Result sync', () => {
    expectTypeOf(mixedNumber.unwrap()).toEqualTypeOf<number | string>();
  });

  it('has no type guards', () => {
    expectTypeOf(chain).not.toHaveProperty('isOk');
    expectTypeOf(chain).not.toHaveProperty('isErr');
    expectTypeOf(chain).not.toHaveProperty('isDefect');

    // @ts-expect-error a pending value cannot be narrowed, await it first
    expectTypeOf<typeof chain.isOk>().toBeAny();
  });
});


describe('and and zip', () => {
  it('and with a sync Result accumulates the error', () => {
    expectTypeOf(chain.and(fallbackSync('x'))).toEqualTypeOf<AsyncResult<boolean, string | ParseError>>();
  });

  it('and with an AsyncResult or a promise of a Result accumulates the error', () => {
    expectTypeOf(chain.and(fallbackAsync('x'))).toEqualTypeOf<AsyncResult<boolean, string | TimeoutError>>();
    expectTypeOf(chain.and(loadPromise(1))).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
  });

  it('zip with a sync Result pairs the values and accumulates the error', () => {
    expectTypeOf(chain.zip(fallbackSync('x'))).toEqualTypeOf<AsyncResult<[number, boolean], string | ParseError>>();
  });

  it('zip with an AsyncResult or a promise of a Result pairs the values', () => {
    expectTypeOf(chain.zip(fallbackAsync('x'))).toEqualTypeOf<AsyncResult<[number, boolean], string | TimeoutError>>();
    expectTypeOf(chain.zip(loadPromise(1))).toEqualTypeOf<AsyncResult<[number, string], string | ParseError>>();
  });

  it('awaiting them gives a Result', async () => {
    expectTypeOf(await chain.and(fallbackSync('x'))).toEqualTypeOf<SyncResult<boolean, string | ParseError>>();
    expectTypeOf(await chain.zip(fallbackSync('x'))).toEqualTypeOf<SyncResult<[number, boolean], string | ParseError>>();
  });

  it('has no toJSON and no iterator', () => {
    expectTypeOf(chain).not.toHaveProperty('toJSON');
    expectTypeOf(chain).not.toHaveProperty(Symbol.iterator);
  });
});

function passed<T, E>(source: AsyncResult<T, E>): AsyncResult<T, E> {
  return source
    .map((value) => value)
    .mapErr((error) => error)
    .tap((value) => value);
}

function recovered<T, E>(source: AsyncResult<T, E>, fallback: () => Promise<T>): AsyncResult<T, never> {
  return source.recover(fallback);
}

describe('generic code', () => {
  it('keeps a type parameter through an async chain', () => {
    expectTypeOf(passed(chain)).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(recovered(chain, () => measureAsync('x'))).toEqualTypeOf<AsyncResult<number, never>>();
  });
});
