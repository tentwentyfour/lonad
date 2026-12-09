import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { ErrorJSON } from '#lonad/internal/error-json';
import type { NoneError } from '#lonad/internal/none-error';
import {
  none,
  type Optional,
  some,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import {
  err,
  type Defect,
  type Err,
  type ErrOf,
  type LiftResult,
  type ModeResult,
  ok,
  type Ok,
  type OkOf,
  type SyncResult,
  type Result,
  type ResultInTap,
  type ResultJSON,
} from '#lonad/result/result-core';

class NotFoundError extends Error {
  readonly kind = 'not-found';
}

class TimeoutError extends Error {
  readonly kind = 'timeout';
}

class ParseError extends Error {
  readonly kind = 'parse';
}

declare const result: SyncResult<number, string>;
declare const nullableResult: SyncResult<number | null, string>;
declare const pending: AsyncResult<number, string>;
declare const eitherResult: Result<number, string>;
declare const resultWithErrors: SyncResult<number, NotFoundError | TimeoutError>;
declare const numberOrPromise: () => number | Promise<string>;
declare const loadAsync: (value: number) => AsyncResult<string, NotFoundError>;
declare const loadPromise: (value: number) => Promise<SyncResult<string, TimeoutError>>;
declare const fallbackSync: (error: string) => SyncResult<boolean, ParseError>;
declare const fallbackAsync: (error: string) => AsyncResult<boolean, ParseError>;
declare const lengthAsync: (error: string) => Promise<number>;
declare const parseNumber: (value: number) => ReturnType<typeof JSON.parse>;
declare const parseUnknown: (value: number) => unknown;
declare const anyValue: ReturnType<typeof JSON.parse>;
declare const returnAny: () => ReturnType<typeof JSON.parse>;
declare const returnAnyAsync: () => Promise<ReturnType<typeof JSON.parse>>;
declare const loadNumber: (value: number) => Promise<number>;
declare const branches: SyncResult<number, never> | SyncResult<never, 'negative'>;
declare const tagsResult: SyncResult<string | string[], 'e'>;
declare const readonlyListResult: SyncResult<string | readonly number[], 'e'>;
declare const toParseError: (error: NotFoundError) => ParseError;
declare const fromNumber: (error: number) => ParseError;
declare const fromAnything: (error: unknown) => Promise<ParseError>;
declare const validate: (value: number) => number | SyncResult<never, 'negative'>;
declare const validateAsync: (value: number) => Promise<number | SyncResult<never, 'negative'>>;
declare const fallbackOrFail: (error: unknown) => boolean | SyncResult<never, ParseError>;
declare const threeBranches: SyncResult<number, never> | SyncResult<never, 'a'> | SyncResult<never, 'b'>;

function reportErrors(errors: string[]): string {
  return errors.join(', ');
}

function lock(): SyncResult<void, 'locked'> {
  return ok();
}

function positiveValue<T, E>(source: SyncResult<T, E>): T | null {
  return source.isOkAnd(Boolean)
    ? source.value
    : null;
}

function keepError<T, E>(source: SyncResult<T, E>): SyncResult<T, E> {
  return source.mapErr((error) => error);
}

function isNotFound(error: NotFoundError | TimeoutError): error is NotFoundError {
  return error.kind === 'not-found';
}

function isNullValue(value: number | null): value is null {
  return value === null;
}

function isPositive(value: number): value is number & { readonly positive: true } {
  return value > 0;
}

describe('sync stays sync', () => {
  it('map with a sync callback gives a Result', () => {
    expectTypeOf(result.map((value) => String(value))).toEqualTypeOf<SyncResult<string, string>>();
  });

  it('map with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.map((value) => Promise.resolve(String(value)))).toEqualTypeOf<AsyncResult<string, string>>();
  });

  it('awaiting an AsyncResult gives a Result', async () => {
    const settled = await result.map((value) => Promise.resolve(String(value)));

    expectTypeOf(settled).toEqualTypeOf<SyncResult<string, string>>();
  });

  it('map with a callback returning a union with a Promise gives a Result of the awaited union', () => {
    expectTypeOf(result.map(numberOrPromise)).toEqualTypeOf<Result<number | string, string>>();
  });

  it('mapErr with a sync callback gives a Result of the new error', () => {
    expectTypeOf(result.mapErr((error) => error.length)).toEqualTypeOf<SyncResult<number, number>>();
  });

  it('mapErr with an async callback gives an AsyncResult of the awaited error', () => {
    expectTypeOf(result.mapErr(lengthAsync)).toEqualTypeOf<AsyncResult<number, number>>();
  });

  it('tap with a sync callback keeps the Result', () => {
    expectTypeOf(result.tap(() => undefined)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('tap with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.tap(() => Promise.resolve(undefined))).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('tapErr with a sync callback keeps the Result', () => {
    expectTypeOf(result.tapErr(() => undefined)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('tapErr with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.tapErr(() => Promise.resolve(undefined))).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('recover with a sync callback widens the value and drops the error', () => {
    expectTypeOf(result.recover((error) => error.length > 0)).toEqualTypeOf<SyncResult<number | boolean, never>>();
  });

  it('recover with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.recover(() => Promise.resolve('fallback'))).toEqualTypeOf<AsyncResult<number | string, never>>();
  });

  it('recoverDefect with a sync callback widens the value and keeps the error', () => {
    expectTypeOf(result.recoverDefect(() => 'fallback')).toEqualTypeOf<SyncResult<number | string, string>>();
  });

  it('recoverDefect with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.recoverDefect(() => Promise.resolve('fallback'))).toEqualTypeOf<AsyncResult<number | string, string>>();
  });

  it('tapDefect with an async callback gives an AsyncResult', () => {
    expectTypeOf(result.tapDefect(() => Promise.resolve(undefined))).toEqualTypeOf<AsyncResult<number, string>>();
  });
});

describe('error accumulation', () => {
  it('flatMap with a sync Result accumulates the error', () => {
    const chained = result.flatMap((value) => {
      return value > 0
        ? ok(String(value))
        : err(new ParseError());
    });

    expectTypeOf(chained).toEqualTypeOf<SyncResult<string, string | ParseError>>();
  });

  it('flatMap with an AsyncResult accumulates the error', () => {
    expectTypeOf(result.flatMap(loadAsync)).toEqualTypeOf<AsyncResult<string, string | NotFoundError>>();
  });

  it('flatMap with a Promise of a Result accumulates the error', () => {
    expectTypeOf(result.flatMap(loadPromise)).toEqualTypeOf<AsyncResult<string, string | TimeoutError>>();
  });

  it('flatMap with an error mapper replaces the error of the step only', () => {
    expectTypeOf(result.flatMap(loadAsync, () => 'missing')).toEqualTypeOf<AsyncResult<string, string>>();
    expectTypeOf(result.flatMap(loadAsync, () => new ParseError())).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
  });

  it('flatMap passes the typed error of the step to the mapper', () => {
    void result.flatMap(loadAsync, (error) => {
      expectTypeOf(error).toEqualTypeOf<NotFoundError>();

      return error.kind;
    });
  });

  it('flatMap passes a NoneError to the mapper for an Optional', () => {
    const mapped = result.flatMap(() => some('a'), (error) => {
      expectTypeOf(error).toEqualTypeOf<NoneError>();

      return 'missing';
    });

    expectTypeOf(mapped).toEqualTypeOf<SyncResult<string, string>>();
  });

  it('flatMap takes an error mapper passed by name, after a callback with an untyped parameter', () => {
    expectTypeOf(result.flatMap((value) => loadAsync(value), toParseError)).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
    expectTypeOf(result.flatMap((value) => loadAsync(value), fromAnything)).toEqualTypeOf<AsyncResult<string, string | ParseError>>();
  });

  it('flatMap rejects an error mapper passed by name that does not take the error of the step', () => {
    expectTypeOf<SyncResult<number, string>['flatMap']>().toBeFunction();

    // @ts-expect-error the error of the step is a NotFoundError, not a number
    void result.flatMap((value) => loadAsync(value), fromNumber);
  });

  it('flatMap with an async error mapper gives a Result, since the mapper only runs for an Err', () => {
    expectTypeOf(result.flatMap(() => ok(true), () => Promise.resolve(new ParseError()))).toEqualTypeOf<Result<boolean, string | ParseError>>();
  });

  it('flatMap rejects a callback that does not return a Result', () => {
    expectTypeOf<SyncResult<number, string>['flatMap']>().toBeFunction();

    // @ts-expect-error the callback must return a Result
    void result.flatMap((value) => value);
  });

  it('orElse replaces the error with the error of the callback', () => {
    expectTypeOf(result.orElse(fallbackSync)).toEqualTypeOf<SyncResult<number | boolean, ParseError>>();
  });

  it('orElse with an AsyncResult gives an AsyncResult', () => {
    expectTypeOf(result.orElse(fallbackAsync)).toEqualTypeOf<AsyncResult<number | boolean, ParseError>>();
  });

  it('orElse with a callback that cannot fail removes the error', () => {
    expectTypeOf(result.orElse(() => ok('fallback'))).toEqualTypeOf<SyncResult<number | string, never>>();
  });
});

describe('or', () => {
  it('replaces the error with the error of the other Result', () => {
    expectTypeOf(result.or(fallbackSync('x'))).toEqualTypeOf<SyncResult<number | boolean, ParseError>>();
  });

  it('removes the error with an Ok', () => {
    expectTypeOf(err('failed').or(ok(1))).toEqualTypeOf<SyncResult<number, never>>();
  });

  it('gives an AsyncResult for an AsyncResult or a promise of a Result', () => {
    expectTypeOf(result.or(loadAsync(1))).toEqualTypeOf<AsyncResult<number | string, NotFoundError>>();
    expectTypeOf(result.or(loadPromise(1))).toEqualTypeOf<AsyncResult<number | string, TimeoutError>>();
  });

  it('keeps an AsyncResult async', () => {
    expectTypeOf(pending.or(ok(1))).toEqualTypeOf<AsyncResult<number, never>>();
  });

  it('turns None into a NoneError', () => {
    expectTypeOf(result.or(some('fallback'))).toEqualTypeOf<SyncResult<number | string, NoneError>>();
  });

  it('rejects something else than a Result or an Optional', () => {
    // @ts-expect-error a number is not a Result
    expectTypeOf(result.or(1)).toBeObject();
  });
});

describe('recoverIf', () => {
  it('removes the guarded error with a type guard', () => {
    expectTypeOf(resultWithErrors.recoverIf(isNotFound, () => 0)).toEqualTypeOf<SyncResult<number, TimeoutError>>();
  });

  it('passes the guarded error to the handler', () => {
    resultWithErrors.recoverIf(isNotFound, (error) => {
      expectTypeOf(error).toEqualTypeOf<NotFoundError>();

      return 0;
    });
  });

  it('keeps the error with a boolean predicate', () => {
    expectTypeOf(resultWithErrors.recoverIf((error) => error.message === '', () => 0))
      .toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError>>();
  });

  it('gives an AsyncResult with an async predicate', () => {
    expectTypeOf(resultWithErrors.recoverIf(() => Promise.resolve(true), () => 0))
      .toEqualTypeOf<AsyncResult<number, NotFoundError | TimeoutError>>();
  });

  it('gives an AsyncResult with an async handler', () => {
    expectTypeOf(resultWithErrors.recoverIf(isNotFound, () => Promise.resolve('fallback')))
      .toEqualTypeOf<AsyncResult<number | string, TimeoutError>>();
  });
});

describe('defects', () => {
  it('tapDefect keeps the error', () => {
    expectTypeOf(resultWithErrors.tapDefect(() => undefined)).toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError>>();
  });

  it('recoverDefect keeps the error', () => {
    expectTypeOf(resultWithErrors.recoverDefect(() => 0)).toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError>>();
  });

  it('catchDefect adds the new error', () => {
    expectTypeOf(resultWithErrors.catchDefect(() => new ParseError()))
      .toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError | ParseError>>();
  });

  it('catchDefect with an async callback adds the awaited error', () => {
    expectTypeOf(result.catchDefect(() => Promise.resolve(new ParseError()))).toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('passes the cause as unknown', () => {
    result.catchDefect((cause) => {
      expectTypeOf(cause).toBeUnknown();

      return new ParseError();
    });
  });
});

describe('match', () => {
  it('gives the union of the three handler returns', () => {
    const matched = result.match({
      ok: (value) => value,
      err: (error) => error,
      defect: () => false,
    });

    expectTypeOf(matched).toEqualTypeOf<number | string | false>();
  });

  it('keeps literal returns', () => {
    const status = result.match({
      ok: () => 'active',
      err: () => 'inactive',
      defect: () => 'broken',
    });

    expectTypeOf(status).toEqualTypeOf<'active' | 'inactive' | 'broken'>();
  });

  it('does not make returned objects readonly', () => {
    const matched = result.match({
      ok: (value) => ({ items: [value] }),
      err: () => null,
      defect: () => undefined,
    });

    expectTypeOf(matched).toEqualTypeOf<{ items: number[] } | null | undefined>();
  });

  it('types the handler arguments', () => {
    result.match({
      ok: (value) => {
        expectTypeOf(value).toEqualTypeOf<number>();
      },
      err: (error) => {
        expectTypeOf(error).toEqualTypeOf<string>();
      },
      defect: (cause) => {
        expectTypeOf(cause).toBeUnknown();
      },
    });
  });

  it('requires the defect handler', () => {
    expectTypeOf<SyncResult<number, string>['match']>().parameter(0).toHaveProperty('defect');

    // @ts-expect-error the defect handler is required
    result.match({
      ok: (value) => value,
      err: (error) => error,
    });
  });

  it('requires the err handler', () => {
    expectTypeOf<SyncResult<number, string>['match']>().parameter(0).toHaveProperty('err');

    // @ts-expect-error the err handler is required
    result.match({
      ok: (value) => value,
      defect: () => 0,
    });
  });
});

describe('filter', () => {
  it('narrows the value and adds the rejection error with a type guard', () => {
    expectTypeOf(result.filter(isPositive, () => new ParseError()))
      .toEqualTypeOf<SyncResult<number & { readonly positive: true }, string | ParseError>>();
  });

  it('keeps the value with a boolean predicate', () => {
    expectTypeOf(result.filter((value) => value > 0, () => new ParseError()))
      .toEqualTypeOf<SyncResult<number, string | ParseError>>();
  });

  it('gives an AsyncResult with an async predicate', () => {
    expectTypeOf(result.filter((value) => Promise.resolve(value > 0), () => new ParseError()))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('gives a Result, sync or async, with an async onReject', () => {
    expectTypeOf(result.filter((value) => value > 0, async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<Result<number, string | ParseError>>();
    expectTypeOf(result.filter(isPositive, async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<Result<number & { readonly positive: true }, string | ParseError>>();
  });

  it('gives an AsyncResult with an async predicate and an async onReject', () => {
    expectTypeOf(result.filter((value) => Promise.resolve(value > 0), async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
    expectTypeOf(pending.filter((value) => value > 0, async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('does not let any in through a type guard to any[]', () => {
    expectTypeOf(ok<unknown>([1]).filter(Array.isArray, () => 'not a list')).toEqualTypeOf<SyncResult<unknown[], 'not a list'>>();
    expectTypeOf(tagsResult.filter(Array.isArray, () => 'not a list')).toEqualTypeOf<SyncResult<string[], 'e' | 'not a list'>>();
    expectTypeOf(readonlyListResult.filter(Array.isArray, () => 'not a list')).toEqualTypeOf<SyncResult<readonly number[], 'e' | 'not a list'>>();
  });
});

describe('reject', () => {
  it('removes the type of a type guard and adds the rejection error', () => {
    expectTypeOf(nullableResult.reject(isNullValue, () => new ParseError()))
      .toEqualTypeOf<SyncResult<number, string | ParseError>>();
  });

  it('passes the rejected value, typed by the guard, to onReject', () => {
    nullableResult.reject(isNullValue, (value) => {
      expectTypeOf(value).toEqualTypeOf<null>();

      return new ParseError();
    });
  });

  it('keeps the value with a boolean predicate', () => {
    expectTypeOf(result.reject((value) => value > 0, () => new ParseError()))
      .toEqualTypeOf<SyncResult<number, string | ParseError>>();
  });

  it('gives an AsyncResult with an async predicate', () => {
    expectTypeOf(result.reject((value) => Promise.resolve(value > 0), () => new ParseError()))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('gives a Result, sync or async, with an async onReject', () => {
    expectTypeOf(result.reject((value) => value > 0, async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<Result<number, string | ParseError>>();
    expectTypeOf(nullableResult.reject(isNullValue, async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<Result<number, string | ParseError>>();
  });

  it('gives an AsyncResult with an async predicate and an async onReject', () => {
    expectTypeOf(result.reject((value) => Promise.resolve(value > 0), async () => Promise.resolve(new ParseError())))
      .toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });
});

describe('variant narrowing', () => {
  it('isOk narrows to Ok and exposes the value', () => {
    if (result.isOk()) {
      expectTypeOf(result).toEqualTypeOf<Ok<number>>();
      expectTypeOf(result.value).toEqualTypeOf<number>();
    }
  });

  it('isErr narrows to Err and exposes the error', () => {
    if (result.isErr()) {
      expectTypeOf(result).toEqualTypeOf<Err<never, string>>();
      expectTypeOf(result.error).toEqualTypeOf<string>();
    }
  });

  it('isOkAnd narrows to Ok and exposes the value', () => {
    if (result.isOkAnd((value) => value > 0)) {
      expectTypeOf(result).toExtend<Ok<number>>();
      expectTypeOf(result.value).toEqualTypeOf<number>();
    }
  });

  it('isErrAnd narrows to Err and exposes the error', () => {
    if (result.isErrAnd((error) => error !== '')) {
      expectTypeOf(result).toExtend<Err<never, string>>();
      expectTypeOf(result.error).toEqualTypeOf<string>();
    }
  });

  it('isOkAnd and isErrAnd do not narrow when they return false', () => {
    if (!result.isOkAnd((value) => value > 0)) {
      expectTypeOf(result).toEqualTypeOf<SyncResult<number, string>>();
    }

    if (!result.isErrAnd((error) => error !== '')) {
      expectTypeOf(result).toEqualTypeOf<SyncResult<number, string>>();
    }
  });

  it('isOkAnd narrows a generic Result and a union of branches', () => {
    expectTypeOf(positiveValue(result)).toEqualTypeOf<number | null>();

    if (branches.isOkAnd((value) => value > 0)) {
      expectTypeOf(branches.value).toEqualTypeOf<number>();
    }
  });

  it('isOkAnd and isErrAnd give a boolean or a promise of one on a Result that can be async', () => {
    expectTypeOf(eitherResult.isOkAnd((value) => value > 0)).toEqualTypeOf<boolean | Promise<boolean>>();
    expectTypeOf(eitherResult.isErrAnd((error) => error === '')).toEqualTypeOf<boolean | Promise<boolean>>();
  });

  it('isDefect narrows to Defect and exposes the cause', () => {
    if (result.isDefect()) {
      expectTypeOf(result).toEqualTypeOf<Defect>();
      expectTypeOf(result.cause).toBeUnknown();
    }
  });

  it('a narrowed Err or Defect fits a Result with another value type', () => {
    if (!result.isOk()) {
      expectTypeOf(result).toExtend<SyncResult<boolean, string>>();
    }
  });

  it('a narrowed Ok fits a Result with another error type', () => {
    if (result.isOk()) {
      expectTypeOf(result).toExtend<SyncResult<number, ParseError>>();
    }
  });

  it('narrows a generic Result', () => {
    expectTypeOf(valueOrNull(result)).toEqualTypeOf<number | null>();
  });

  it('matches a generic Result', () => {
    expectTypeOf(matchedGeneric(result)).toEqualTypeOf<number | string | null>();
  });

  it('does not expose the value without narrowing', () => {
    // @ts-expect-error value only exists on Ok
    expectTypeOf(result.value).toEqualTypeOf<number>();
  });

  it('does not expose the error without narrowing', () => {
    // @ts-expect-error error only exists on Err
    expectTypeOf(result.error).toEqualTypeOf<string>();
  });

  it('discriminates on kind', () => {
    if (result.kind === 'ok') {
      expectTypeOf(result.value).toEqualTypeOf<number>();
    }
  });
});

describe('any and unknown', () => {
  it('keeps a callback returning any sync, and turns any into unknown', () => {
    expectTypeOf(result.map(parseNumber)).toEqualTypeOf<SyncResult<unknown, string>>();
  });

  it('turns any into unknown for ok and err', () => {
    expectTypeOf(ok(anyValue)).toEqualTypeOf<SyncResult<unknown, never>>();
    expectTypeOf(err(anyValue)).toEqualTypeOf<SyncResult<never>>();
  });

  it('turns any returned by a callback into unknown', () => {
    expectTypeOf(result.map(returnAnyAsync)).toEqualTypeOf<AsyncResult<unknown, string>>();
    expectTypeOf(result.mapErr(returnAny)).toEqualTypeOf<SyncResult<number>>();
    expectTypeOf(result.filter((value) => value > 0, returnAny)).toEqualTypeOf<SyncResult<number>>();
    expectTypeOf(result.recover(returnAny)).toEqualTypeOf<SyncResult<unknown, never>>();
    expectTypeOf(result.recoverDefect(returnAny)).toEqualTypeOf<SyncResult<unknown, string>>();
    expectTypeOf(result.catchDefect(returnAny)).toEqualTypeOf<SyncResult<number>>();
  });

  it('turns an any Result into unknown on both sides', () => {
    expectTypeOf(result.flatMap(returnAny)).toEqualTypeOf<SyncResult<unknown>>();
    expectTypeOf(result.orElse(returnAny)).toEqualTypeOf<SyncResult<unknown>>();
    expectTypeOf(result.and(anyValue)).toEqualTypeOf<SyncResult<unknown>>();
    expectTypeOf(result.zip(anyValue)).toEqualTypeOf<SyncResult<[number, unknown]>>();
    expectTypeOf<OkOf<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
    expectTypeOf<ErrOf<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
  });

  it('keeps a callback returning unknown sync', () => {
    expectTypeOf(result.map(parseUnknown)).toEqualTypeOf<SyncResult<unknown, string>>();
  });
});

describe('constructors', () => {
  it('ok gives a Result of never', () => {
    expectTypeOf(ok(1)).toEqualTypeOf<SyncResult<number, never>>();
  });

  it('err gives a Result with a never value', () => {
    expectTypeOf(err('failure')).toEqualTypeOf<SyncResult<never, 'failure'>>();
  });

  it('ok and err are assignable to a wider Result', () => {
    expectTypeOf(ok(1)).toExtend<SyncResult<number, string>>();
    expectTypeOf(err('failure')).toExtend<SyncResult<number, string>>();
  });

  it('keeps literal types out of the value', () => {
    expectTypeOf(ok('text')).toEqualTypeOf<SyncResult<string, never>>();
  });

  it('ok takes the error type as a second type argument', () => {
    expectTypeOf(ok<number, 'missing'>(1)).toEqualTypeOf<SyncResult<number, 'missing'>>();
  });

  it('ok does not take its error type from where it is used', () => {
    expectTypeOf(ok('text').flatMap(() => ok(1))).toEqualTypeOf<SyncResult<number, never>>();
  });

  it('ok with an error type can seed a reduce', () => {
    const total = [
      1,
      2,
    ].reduce((sum, value) => sum.flatMap((current) => value > 0
      ? ok(current + value)
      : err('negative')), ok<number, 'negative'>(0));

    expectTypeOf(total).toEqualTypeOf<SyncResult<number, 'negative'>>();
  });

  it('ok without a value gives a Result of void', () => {
    expectTypeOf(ok()).toEqualTypeOf<SyncResult<void, never>>();
    expectTypeOf(ok<void, 'locked'>()).toEqualTypeOf<SyncResult<void, 'locked'>>();
  });

  it('ok without a value can be returned as a Result of void', () => {
    expectTypeOf(lock).returns.toEqualTypeOf<SyncResult<void, 'locked'>>();
  });

  it('ok without a value does not fit a Result of another value type', () => {
    // @ts-expect-error undefined is not a number
    expectTypeOf(ok()).toExtend<SyncResult<number, never>>();
  });
});

describe('array errors', () => {
  it('err keeps the literals of an array, but not readonly', () => {
    expectTypeOf(err([
      'a',
      'b',
    ])).toEqualTypeOf<SyncResult<never, ['a', 'b']>>();
  });

  it('mapErr returns an array that fits a mutable array', () => {
    const listed = result.mapErr((error) => [error]);

    expectTypeOf(listed).toEqualTypeOf<SyncResult<number, [string]>>();
    expectTypeOf(listed.tapErr(reportErrors)).toEqualTypeOf<SyncResult<number, [string]>>();
  });

  it('filter, catchDefect and flatMap return arrays that fit a mutable array', () => {
    expectTypeOf(result.filter((value) => value > 0, () => ['negative'])).toEqualTypeOf<SyncResult<number, string | ['negative']>>();
    expectTypeOf(result.catchDefect(() => ['broken'])).toEqualTypeOf<SyncResult<number, string | ['broken']>>();
    expectTypeOf(result.flatMap(loadAsync, () => ['missing'])).toEqualTypeOf<AsyncResult<string, string | ['missing']>>();
  });

  it('keeps an error of a type parameter in generic code', () => {
    expectTypeOf(keepError(result)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps the literals of an object', () => {
    expectTypeOf(err({ type: 'not-found' })).toEqualTypeOf<SyncResult<never, { readonly type: 'not-found' }>>();
  });
});

describe('OkOf and ErrOf', () => {
  it('extract from a Result', () => {
    expectTypeOf<OkOf<SyncResult<number, string>>>().toEqualTypeOf<number>();
    expectTypeOf<ErrOf<SyncResult<number, string>>>().toEqualTypeOf<string>();
  });

  it('extract from an AsyncResult', () => {
    expectTypeOf<OkOf<AsyncResult<number, string>>>().toEqualTypeOf<number>();
    expectTypeOf<ErrOf<AsyncResult<number, string>>>().toEqualTypeOf<string>();
  });

  it('extract from a Promise of a Result', () => {
    expectTypeOf<OkOf<Promise<SyncResult<number, string>>>>().toEqualTypeOf<number>();
    expectTypeOf<ErrOf<Promise<SyncResult<number, string>>>>().toEqualTypeOf<string>();
  });
});

describe('terminal methods', () => {
  it('toAsync gives an AsyncResult', () => {
    expectTypeOf(result.toAsync()).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('unwrap gives the value', () => {
    expectTypeOf(result.unwrap()).toEqualTypeOf<number>();
  });

  it('unwrap takes a message', () => {
    expectTypeOf(result.unwrap('User not found')).toEqualTypeOf<number>();
  });

  it('unwrapErr gives the error', () => {
    expectTypeOf(result.unwrapErr()).toEqualTypeOf<string>();
  });

  it('unwrapOr gives the union of the value and the fallback', () => {
    expectTypeOf(result.unwrapOr('fallback')).toEqualTypeOf<number | string>();
  });

  it('unwrapOrElse gives the union of the value and the computed fallback', () => {
    expectTypeOf(result.unwrapOrElse(() => null)).toEqualTypeOf<number | null>();
  });

  it('merge gives the union of the value and the error', () => {
    expectTypeOf(result.merge()).toEqualTypeOf<number | string>();
  });

  it('isOkAnd and isErrAnd give a boolean', () => {
    expectTypeOf(result.isOkAnd((value) => value > 0)).toEqualTypeOf<boolean>();
    expectTypeOf(result.isErrAnd((error) => error === '')).toEqualTypeOf<boolean>();
  });
});

describe('ModeResult', () => {
  it('is a SyncResult on a SyncResult', () => {
    expectTypeOf<ModeResult<number, string, SyncResult<number, string>>>().toEqualTypeOf<SyncResult<number, string>>();
  });

  it('is an AsyncResult on an AsyncResult', () => {
    expectTypeOf<ModeResult<number, string, AsyncResult<number, string>>>().toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('is either on a Result', () => {
    expectTypeOf<ModeResult<number, string, Result<number, string>>>().toEqualTypeOf<Result<number, string>>();
  });
});

describe('LiftResult', () => {
  it('is a Result for a plain return type on a SyncResult', () => {
    expectTypeOf<LiftResult<number, number, string>>().toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf<LiftResult<number, number, string>>().toEqualTypeOf<SyncResult<number, string>>();
  });

  it('is an AsyncResult for a promise-like return type on a SyncResult', () => {
    expectTypeOf<LiftResult<Promise<number>, number, string>>().toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('is a Result for a union with a promise-like', () => {
    expectTypeOf<LiftResult<number | Promise<number>, number, string>>().toEqualTypeOf<Result<number, string>>();
  });

  it('is an AsyncResult for a plain return type on an AsyncResult', () => {
    expectTypeOf<LiftResult<number, number, string, AsyncResult<number, string>>>().toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('is an AsyncResult for a promise-like return type on an AsyncResult', () => {
    expectTypeOf<LiftResult<Promise<number>, number, string, AsyncResult<number, string>>>().toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('stays sync for any and unknown on a SyncResult', () => {
    expectTypeOf<LiftResult<ReturnType<typeof JSON.parse>, number, string>>().toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf<LiftResult<unknown, number, string>>().toEqualTypeOf<SyncResult<number, string>>();
  });
});

describe('and', () => {
  it('with a sync Result replaces the value and accumulates the errors', () => {
    expectTypeOf(result.and(fallbackSync('x'))).toEqualTypeOf<SyncResult<boolean, string | ParseError>>();
  });

  it('with an AsyncResult gives an AsyncResult', () => {
    expectTypeOf(result.and(fallbackAsync('x'))).toEqualTypeOf<AsyncResult<boolean, string | ParseError>>();
  });

  it('with a promise of a Result gives an AsyncResult', () => {
    expectTypeOf(result.and(loadPromise(1))).toEqualTypeOf<AsyncResult<string, string | TimeoutError>>();
  });

  it('accumulates the errors of consecutive calls', () => {
    expectTypeOf(resultWithErrors.and(fallbackSync('x')).and(loadAsync(1)))
      .toEqualTypeOf<AsyncResult<string, NotFoundError | TimeoutError | ParseError>>();
  });

  it('keeps an async receiver async', () => {
    expectTypeOf(ok(1).toAsync().and(fallbackSync('x'))).toEqualTypeOf<AsyncResult<boolean, ParseError>>();
  });

  it('rejects an argument that is not a Result', () => {
    expectTypeOf(result).toHaveProperty('and');

    // @ts-expect-error a number is not a Result
    expectTypeOf(result.and(1)).toBeObject();
  });
});

describe('zip', () => {
  it('with a sync Result pairs the values and accumulates the errors', () => {
    expectTypeOf(result.zip(fallbackSync('x'))).toEqualTypeOf<SyncResult<[number, boolean], string | ParseError>>();
  });

  it('with an AsyncResult gives an AsyncResult', () => {
    expectTypeOf(result.zip(fallbackAsync('x'))).toEqualTypeOf<AsyncResult<[number, boolean], string | ParseError>>();
  });

  it('with a promise of a Result gives an AsyncResult', () => {
    expectTypeOf(result.zip(loadPromise(1))).toEqualTypeOf<AsyncResult<[number, string], string | TimeoutError>>();
  });

  it('nests the pairs of consecutive calls', () => {
    expectTypeOf(result.zip(fallbackSync('x')).zip(ok('text')))
      .toEqualTypeOf<SyncResult<[[number, boolean], string], string | ParseError>>();
  });

  it('keeps an async receiver async', () => {
    expectTypeOf(ok(1).toAsync().zip(fallbackSync('x'))).toEqualTypeOf<AsyncResult<[number, boolean], ParseError>>();
  });

  it('rejects an argument that is not a Result', () => {
    expectTypeOf(result).toHaveProperty('zip');

    // @ts-expect-error a number is not a Result
    expectTypeOf(result.zip(1)).toBeObject();
  });
});

describe('toJSON', () => {
  it('gives a ResultJSON of the value and error types', () => {
    expectTypeOf(result.toJSON()).toEqualTypeOf<ResultJSON<number, string>>();
    expectTypeOf(ok(1).toJSON()).toEqualTypeOf<ResultJSON<number, never>>();
    expectTypeOf(err('failure').toJSON()).toEqualTypeOf<ResultJSON<never, 'failure'>>();
  });

  it('has the five serialized shapes', () => {
    expectTypeOf<ResultJSON<number, string>>().toEqualTypeOf<
      | {
        kind: 'ok';
        value: number;
      }
      | {
        kind: 'err';
        error: string;
        errorIsError: false;
      }
      | {
        kind: 'err';
        error: ErrorJSON;
        errorIsError: true;
      }
      | {
        kind: 'defect';
        cause: unknown;
        causeIsError: false;
      }
      | {
        kind: 'defect';
        cause: ErrorJSON;
        causeIsError: true;
      }
    >();
  });

  it('is missing from an AsyncResult', () => {
    expectTypeOf(pending).not.toHaveProperty('toJSON');

    // @ts-expect-error an AsyncResult cannot be serialized, await it first
    expectTypeOf<typeof pending.toJSON>().toBeAny();
  });
});

describe('Symbol.iterator', () => {
  it('yields the value type', () => {
    expectTypeOf([...ok(1)]).toEqualTypeOf<number[]>();
    expectTypeOf([...result]).toEqualTypeOf<number[]>();
    expectTypeOf([...err('failure')]).toEqualTypeOf<never[]>();
  });

  it('is a Generator of the value', () => {
    expectTypeOf(result[Symbol.iterator]()).toEqualTypeOf<Generator<number, void, undefined>>();
  });

  it('is missing from an AsyncResult', () => {
    expectTypeOf(pending).not.toHaveProperty(Symbol.iterator);
  });
});

describe('accepting an Optional', () => {
  it('flatMap of an Optional adds NoneError to the error type', () => {
    expectTypeOf(ok(1).flatMap(() => some('a'))).toEqualTypeOf<SyncResult<string, NoneError>>();
  });

  it('flatMap of None gives SyncResult<never, NoneError>', () => {
    expectTypeOf(ok(1).flatMap(() => none)).toEqualTypeOf<SyncResult<never, NoneError>>();
  });

  it('orElse, and and zip take an Optional', () => {
    expectTypeOf(err('failed').orElse(() => some(1))).toEqualTypeOf<SyncResult<number, NoneError>>();
    expectTypeOf(ok(1).and(some('a'))).toEqualTypeOf<SyncResult<string, NoneError>>();
    expectTypeOf(ok(1).zip(some('a'))).toEqualTypeOf<SyncResult<[number, string], NoneError>>();
  });

  it('OkOf and ErrOf read an Optional', () => {
    expectTypeOf<OkOf<Optional<number>>>().toEqualTypeOf<number>();
    expectTypeOf<ErrOf<Optional<number>>>().toEqualTypeOf<NoneError>();
    expectTypeOf<OkOf<Promise<Optional<number>>>>().toEqualTypeOf<number>();
    expectTypeOf<ErrOf<Promise<Optional<number>>>>().toEqualTypeOf<NoneError>();
  });
});

describe('literal errors', () => {
  it('keeps a literal error of err, and makes an error object readonly', () => {
    expectTypeOf(err('not found')).toEqualTypeOf<SyncResult<never, 'not found'>>();
    expectTypeOf(err({
      code: 'NOT_FOUND',
      id: 1,
    })).toEqualTypeOf<SyncResult<never, {
      readonly code: 'NOT_FOUND';
      readonly id: 1;
    }>>();
  });

  it('keeps a literal error returned by an error callback', () => {
    expectTypeOf(result.filter((value) => value > 0, () => 'negative')).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(resultWithErrors.filter((value) => value > 0, () => 'negative')).toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError | 'negative'>>();
    expectTypeOf(resultWithErrors.mapErr(() => 'failed')).toEqualTypeOf<SyncResult<number, 'failed'>>();
    expectTypeOf(resultWithErrors.catchDefect(() => 'crashed')).toEqualTypeOf<SyncResult<number, NotFoundError | TimeoutError | 'crashed'>>();
  });

  it('keeps a value literal widened', () => {
    expectTypeOf(ok('value')).toEqualTypeOf<SyncResult<string, never>>();
    expectTypeOf(result.map(() => 'value')).toEqualTypeOf<SyncResult<string, string>>();
  });
});

function matchedGeneric<T, E>(source: SyncResult<T, E>): T | E | null {
  return source.match({
    ok: (value) => value,
    err: (error) => error,
    defect: () => null,
  });
}

function valueOrNull<T, E>(source: SyncResult<T, E>): T | null {
  return source.isOk()
    ? source.value
    : null;
}

function passedThrough<T, E>(source: SyncResult<T, E>): SyncResult<T, E> {
  return source.map((value) => value);
}

function mappedAsync<T, E>(source: SyncResult<T, E>, load: (value: T) => Promise<T>): AsyncResult<T, E> {
  return source.map(load);
}

function orNull<T, E>(source: SyncResult<T, E>): SyncResult<T | null, E> {
  return source.map((value) => value ?? null);
}

function tapped<T, E>(source: SyncResult<T, E>, effect: (value: T) => T): SyncResult<T, E> {
  return source.tap(effect);
}

function chainedThrough<T, E>(source: SyncResult<T, E>): SyncResult<T, E> {
  return source.flatMap((value) => ok(value));
}

function mappedErr<T, E>(source: SyncResult<T, E>): SyncResult<T, E> {
  return source.mapErr((error) => error);
}

function kept<T, E, F>(source: SyncResult<T, E>, error: F): SyncResult<T, E | F> {
  return source.filter(() => true, () => error);
}

function rejected<T, E, F>(source: SyncResult<T, E>, error: F): SyncResult<T, E | F> {
  return source.reject(() => false, () => error);
}

function replaced<T, E, F>(source: SyncResult<T, E>, error: F): SyncResult<T, E | F> {
  return source.flatMap((value) => ok(value), () => error);
}

function caught<T, E>(source: SyncResult<T, E>, error: E): SyncResult<T, E> {
  return source.catchDefect(() => error);
}

function tappedErr<T, E>(source: SyncResult<T, E>, effect: (error: E) => E): SyncResult<T, E> {
  return source.tapErr(effect);
}

function recovered<T, E>(source: SyncResult<T, E>, fallback: T): SyncResult<T, never> {
  return source.recover(() => fallback);
}

function recoveredIf<T, E>(source: SyncResult<T, E>, fallback: T): SyncResult<T, E> {
  return source.recoverIf(() => true, () => fallback);
}

function recoveredDefect<T, E>(source: SyncResult<T, E>, fallback: T): SyncResult<T, E> {
  return source.recoverDefect(() => fallback);
}

function orElse<T, E>(source: SyncResult<T, E>): SyncResult<T, E> {
  return source.orElse((error) => err(error));
}

function both<T, U, E>(source: SyncResult<T, E>, other: SyncResult<U, E>): SyncResult<[T, U], E> {
  return source.zip(other);
}

function second<T, U, E>(source: SyncResult<T, E>, other: SyncResult<U, E>): SyncResult<U, E> {
  return source.and(other);
}

function wrapped<T>(value: T): SyncResult<T, string> {
  return ok(value);
}

function failed<E>(error: E): SyncResult<number, E> {
  return err(error);
}

function flatTapped<T, E>(source: SyncResult<T, E>, save: (value: T) => SyncResult<void, E>): SyncResult<T, E> {
  return source.flatTap(save);
}

function nested<T, E>(source: SyncResult<T, E>): SyncResult<SyncResult<T, E>, E> {
  return source.map((value) => ok<T, E>(value));
}

function flattened<T, E>(source: SyncResult<SyncResult<T, E>, E>): SyncResult<T, E> {
  return source.flatten();
}

describe('a callback that returns a Result', () => {
  it('map keeps it as the value', () => {
    expectTypeOf(result.map(() => fallbackSync('x'))).toEqualTypeOf<SyncResult<SyncResult<boolean, ParseError>, string>>();
    expectTypeOf(result.map(loadAsync)).toEqualTypeOf<AsyncResult<SyncResult<string, NotFoundError>, string>>();
    expectTypeOf(result.map(loadPromise)).toEqualTypeOf<AsyncResult<SyncResult<string, TimeoutError>, string>>();
  });

  it('map keeps an Optional as the value', () => {
    expectTypeOf(result.map(() => some(1))).toEqualTypeOf<SyncResult<Optional<number>, string>>();
  });

  it('tap gives a ResultInTap, so that a failed step is not dropped', () => {
    expectTypeOf(result.tap(() => fallbackSync('x'))).toEqualTypeOf<ResultInTap>();
    expectTypeOf(result.tap(loadAsync)).toEqualTypeOf<ResultInTap>();
    expectTypeOf(result.tap(loadPromise)).toEqualTypeOf<ResultInTap>();
    expectTypeOf(pending.tap(() => fallbackSync('x'))).toEqualTypeOf<ResultInTap>();
    expectTypeOf(resultWithErrors.tap(validate)).toEqualTypeOf<ResultInTap>();
    expectTypeOf(resultWithErrors.tap(validateAsync)).toEqualTypeOf<ResultInTap>();
  });

  it('tap keeps the Result for an effect that returns an Optional or nothing', () => {
    expectTypeOf(result.tap(() => some(1))).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(result.tap(() => undefined)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(result.tap(loadNumber)).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('tap with an effect that returns any keeps the Result', () => {
    expectTypeOf(result.tap(returnAny)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('flatTap adds the error of the Result and keeps the value', () => {
    expectTypeOf(result.flatTap(() => fallbackSync('x'))).toEqualTypeOf<SyncResult<number, string | ParseError>>();
    expectTypeOf(result.flatTap(loadAsync)).toEqualTypeOf<AsyncResult<number, string | NotFoundError>>();
    expectTypeOf(result.flatTap(loadPromise)).toEqualTypeOf<AsyncResult<number, string | TimeoutError>>();
    expectTypeOf(result.toAsync().flatTap(() => fallbackSync('x'))).toEqualTypeOf<AsyncResult<number, string | ParseError>>();
  });

  it('flatTap turns None into a NoneError and rejects a plain value', () => {
    expectTypeOf(result.flatTap(() => some(1))).toEqualTypeOf<SyncResult<number, string | NoneError>>();

    // @ts-expect-error a plain value is neither a Result nor an Optional
    void result.flatTap(() => 1);
  });

  it('recover keeps it as the value', () => {
    expectTypeOf(result.recover(fallbackSync)).toEqualTypeOf<SyncResult<number | SyncResult<boolean, ParseError>, never>>();
    expectTypeOf(result.recover(fallbackAsync)).toEqualTypeOf<AsyncResult<number | SyncResult<boolean, ParseError>, never>>();
  });

  it('recoverIf keeps it as the value', () => {
    expectTypeOf(resultWithErrors.recoverIf(isNotFound, () => err('gone'))).toEqualTypeOf<SyncResult<number | SyncResult<never, 'gone'>, TimeoutError>>();
  });

  it('recoverDefect keeps it as the value', () => {
    expectTypeOf(resultWithErrors.recoverDefect(() => err('crashed'))).toEqualTypeOf<SyncResult<number | SyncResult<never, 'crashed'>, NotFoundError | TimeoutError>>();
  });
});

describe('flatten', () => {
  it('continues with the Result an Ok holds and combines the errors', () => {
    expectTypeOf(ok(ok(1)).flatten()).toEqualTypeOf<SyncResult<number, never>>();
    expectTypeOf(ok(err('failed')).flatten()).toEqualTypeOf<SyncResult<never, 'failed'>>();
    expectTypeOf(result.map(() => fallbackSync('x')).flatten()).toEqualTypeOf<SyncResult<boolean, string | ParseError>>();
  });

  it('becomes async for an AsyncResult or a promise of a Result', () => {
    expectTypeOf(result.map(loadAsync).flatten()).toEqualTypeOf<AsyncResult<string, string | NotFoundError>>();
    expectTypeOf(ok(loadPromise(1)).flatten()).toEqualTypeOf<AsyncResult<string, TimeoutError>>();
    expectTypeOf(pending.map(() => fallbackSync('x')).flatten()).toEqualTypeOf<AsyncResult<boolean, string | ParseError>>();
  });

  it('turns None into a NoneError', () => {
    expectTypeOf(ok(some(1)).flatten()).toEqualTypeOf<SyncResult<number, NoneError>>();
  });

  it('rejects a Result whose value is not a Result', () => {
    expectTypeOf(ok(ok('text')).flatten()).toEqualTypeOf<SyncResult<string, never>>();

    // @ts-expect-error the value is not a Result
    void result.flatten();
  });
});

describe('a callback that returns a value or a Result', () => {
  it('map keeps both as the value', () => {
    expectTypeOf(resultWithErrors.map(validate)).toEqualTypeOf<SyncResult<number | SyncResult<never, 'negative'>, NotFoundError | TimeoutError>>();
    expectTypeOf(resultWithErrors.map(validateAsync)).toEqualTypeOf<AsyncResult<number | SyncResult<never, 'negative'>, NotFoundError | TimeoutError>>();
  });

  it('recover keeps both as the value', () => {
    expectTypeOf(result.recover(fallbackOrFail)).toEqualTypeOf<SyncResult<number | boolean | SyncResult<never, ParseError>, never>>();
  });
});

describe('a union of Results from several branches', () => {
  it('map, mapErr and flatMap combine the branches', () => {
    expectTypeOf(branches.map((value) => value + 1)).toEqualTypeOf<SyncResult<number, 'negative'>>();
    expectTypeOf(branches.mapErr((error) => error.length)).toEqualTypeOf<SyncResult<number, number>>();
    expectTypeOf(branches.flatMap((value) => ok(String(value)))).toEqualTypeOf<SyncResult<string, 'negative'>>();
  });

  it('filter and recoverIf combine the branches', () => {
    const handled = branches
      .filter((value) => value > 0, () => 'zero' as const)
      .recoverIf((error) => error === 'zero', () => 0);

    expectTypeOf(handled).toEqualTypeOf<SyncResult<number, 'negative'>>();
  });

  it('toAsync combines the branches', () => {
    expectTypeOf(branches.toAsync()).toEqualTypeOf<AsyncResult<number, 'negative'>>();
  });

  it('combines three branches', () => {
    expectTypeOf(threeBranches.map((value) => value)).toEqualTypeOf<SyncResult<number, 'a' | 'b'>>();
  });

  it('terminal methods combine the branches', () => {
    expectTypeOf(branches.unwrapOr(null)).toEqualTypeOf<number | null>();
  });
});

describe('generic code', () => {
  it('keeps a type parameter through the value methods', () => {
    expectTypeOf(passedThrough(result)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(mappedAsync(result, loadNumber)).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(orNull(result)).toEqualTypeOf<SyncResult<number | null, string>>();
    expectTypeOf(tapped(result, (value) => value)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(chainedThrough(result)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(flatTapped(result, () => ok())).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(nested(result)).toEqualTypeOf<SyncResult<SyncResult<number, string>, string>>();
    expectTypeOf(flattened(nested(result))).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps a type parameter through the error methods', () => {
    expectTypeOf(mappedErr(result)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(kept(result, 'other' as const)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(rejected(result, 0)).toEqualTypeOf<SyncResult<number, string | number>>();
    expectTypeOf(replaced(result, 0)).toEqualTypeOf<SyncResult<number, string | number>>();
    expectTypeOf(caught(result, 'boom')).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(tappedErr(result, (error) => error)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps a type parameter through the recovery methods', () => {
    expectTypeOf(recovered(result, 0)).toEqualTypeOf<SyncResult<number, never>>();
    expectTypeOf(recoveredIf(result, 0)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(recoveredDefect(result, 0)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(orElse(result)).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('keeps a type parameter through and, zip and the constructors', () => {
    expectTypeOf(both(result, ok('a'))).toEqualTypeOf<SyncResult<[number, string], string>>();
    expectTypeOf(second(result, ok('a'))).toEqualTypeOf<SyncResult<string, string>>();
    expectTypeOf(wrapped(1)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(failed('x')).toEqualTypeOf<SyncResult<number, string>>();
  });

  it('still gives never for a callback that always throws', () => {
    expectTypeOf(result.map((): never => {
      throw new ParseError('unreachable');
    })).toEqualTypeOf<SyncResult<never, string>>();
  });
});

function either<T, E>(source: Result<T, E>): Result<T, E> {
  return source.map((value) => value);
}

function eitherAgain<T, E>(source: Result<T, E>): Result<T, E> {
  return source.mapErr((error) => error).tap((value) => value);
}

describe('Result, sync or async', () => {
  it('takes a SyncResult and an AsyncResult', () => {
    expectTypeOf(either(result)).toEqualTypeOf<Result<number, string>>();
    expectTypeOf(either(pending)).toEqualTypeOf<Result<number, string>>();
    expectTypeOf(either(eitherAgain(pending))).toEqualTypeOf<Result<number, string>>();
  });

  it('gives back the same kind it was called on', () => {
    expectTypeOf(result.map((value) => value + 1)).toEqualTypeOf<SyncResult<number, string>>();
    expectTypeOf(pending.map((value) => value + 1)).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(eitherResult.map((value) => value + 1)).toEqualTypeOf<Result<number, string>>();
  });

  it('becomes async for an async callback', () => {
    expectTypeOf(eitherResult.map(loadNumber)).toEqualTypeOf<AsyncResult<number, string>>();
  });

  it('gives a value or a promise of it from a terminal method', () => {
    expectTypeOf(eitherResult.unwrapOr(0)).toEqualTypeOf<number | Promise<number>>();
  });

  it('gives a SyncResult when awaited', async () => {
    expectTypeOf(await eitherResult).toEqualTypeOf<SyncResult<number, string>>();
  });
});
