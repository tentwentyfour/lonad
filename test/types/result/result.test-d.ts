import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type { NoneError } from '#lonad/internal/none-error';
import {
  from,
  none,
  type Optional,
  type PresentValue,
  some,
} from '#lonad/optional/optional-core';
import type { AsyncResult } from '#lonad/result/async-result';
import {
  err as coreErr,
  ok as coreOk,
  type Result as ResultEither,
  type ResultJSON,
  type SyncResult,
} from '#lonad/result/result-core';
import type {
  AllErr,
  AllOk,
  ResultCollection,
  ResultPartition,
  ValidateErr,
} from '#lonad/result/result';
import * as Result from '#lonad/result/result';

declare const maybeText: string | undefined;
declare const anyValue: ReturnType<typeof JSON.parse>;
declare const anyJSON: ResultJSON<ReturnType<typeof JSON.parse>, ReturnType<typeof JSON.parse>>;
declare const returnAny: () => ReturnType<typeof JSON.parse>;
declare const thenable: PromiseLike<string>;
declare const read: () => unknown;
declare const asyncNumber: AsyncResult<number, 'late'>;
declare const promisedText: Promise<SyncResult<string, 'promised'>>;
declare function fetchHours(): Promise<number>;
declare const numbers: readonly SyncResult<number, 'x'>[];
declare const asyncNumbers: readonly AsyncResult<number, 'x'>[];
declare const mixedNumbers: readonly (SyncResult<number, 'x'> | AsyncResult<number, 'y'>)[];
declare const eitherNumbers: readonly ResultEither<number, 'x'>[];
declare const anything: unknown;
declare const resultOrText: SyncResult<number, 'x'> | string;
declare const record: Readonly<Record<string, SyncResult<number, 'x'>>>;

class MalformedError extends Error {
  readonly kind = 'malformed';
}

describe('Result.try', () => {
  it('without a mapper gives a Result with a never error', () => {
    expectTypeOf(Result.try(() => 1)).toEqualTypeOf<SyncResult<number, never>>();
  });

  it('with a mapper gives a Result with the mapped error', () => {
    expectTypeOf(Result.try(() => 1, () => new MalformedError())).toEqualTypeOf<SyncResult<number, MalformedError>>();
  });

  it('with a mapper returning an array gives a mutable array error', () => {
    expectTypeOf(Result.try(() => 1, () => ['malformed'])).toEqualTypeOf<SyncResult<number, ['malformed']>>();
  });

  it('passes the cause to the mapper as unknown', () => {
    Result.try(() => 1, (cause) => {
      expectTypeOf(cause).toBeUnknown();

      return new MalformedError();
    });
  });

  it('with an async function gives an AsyncResult', () => {
    expectTypeOf(Result.try(() => Promise.resolve(1))).toEqualTypeOf<AsyncResult<number, never>>();
  });

  it('with an async function and a mapper gives an AsyncResult with the mapped error', () => {
    expectTypeOf(Result.try(() => Promise.resolve(1), () => new MalformedError())).toEqualTypeOf<AsyncResult<number, MalformedError>>();
  });

  it('keeps a function returning unknown sync', () => {
    expectTypeOf(Result.try(read)).toEqualTypeOf<SyncResult<unknown, never>>();
  });

  it('awaiting an async try gives a Result', async () => {
    expectTypeOf(await Result.try(() => Promise.resolve(1))).toEqualTypeOf<SyncResult<number, never>>();
  });
});

describe('Result.try with a function that returns a Result', () => {
  it('keeps the Result as the value', () => {
    expectTypeOf(Result.try(() => coreErr('failed'))).toEqualTypeOf<SyncResult<SyncResult<never, 'failed'>, never>>();
    expectTypeOf(Result.try(() => asyncNumber)).toEqualTypeOf<AsyncResult<SyncResult<number, 'late'>, never>>();
  });

  it('adds only the error of onThrow', () => {
    expectTypeOf(Result.try(() => asyncNumber, () => 'thrown')).toEqualTypeOf<AsyncResult<SyncResult<number, 'late'>, 'thrown'>>();
  });

  it('keeps a Result returned for some values as the value', () => {
    expectTypeOf(Result.try(() => resultOrText)).toEqualTypeOf<SyncResult<SyncResult<number, 'x'> | string, never>>();
  });
});

describe('Result.fromPromise', () => {
  it('without a mapper gives an AsyncResult with a never error', () => {
    expectTypeOf(Result.fromPromise(Promise.resolve(1))).toEqualTypeOf<AsyncResult<number, never>>();
  });

  it('with a mapper gives an AsyncResult with the mapped error', () => {
    expectTypeOf(Result.fromPromise(Promise.resolve(1), () => new MalformedError())).toEqualTypeOf<AsyncResult<number, MalformedError>>();
  });

  it('with an async mapper gives an AsyncResult with the awaited error', () => {
    expectTypeOf(Result.fromPromise(Promise.resolve(1), () => Promise.resolve(new MalformedError())))
      .toEqualTypeOf<AsyncResult<number, MalformedError>>();
  });

  it('passes the reason to the mapper as unknown', () => {
    void Result.fromPromise(Promise.resolve(1), (reason) => {
      expectTypeOf(reason).toBeUnknown();

      return new MalformedError();
    });
  });

  it('accepts a PromiseLike', () => {
    expectTypeOf(Result.fromPromise(thenable)).toEqualTypeOf<AsyncResult<string, never>>();
  });

  it('keeps a Result the promise gives for some values as the value', () => {
    expectTypeOf(Result.fromPromise(Promise.resolve(resultOrText))).toEqualTypeOf<AsyncResult<SyncResult<number, 'x'> | string, never>>();
  });

  it('awaiting it gives a Result', async () => {
    expectTypeOf(await Result.fromPromise(Promise.resolve(1))).toEqualTypeOf<SyncResult<number, never>>();
  });

  it('is always async, even for a value that is not a Promise at the type level', () => {
    expectTypeOf(Result.fromPromise(Promise.resolve(maybeText))).toEqualTypeOf<AsyncResult<string | undefined, never>>();
  });

  it('rejects a value that is not a PromiseLike', () => {
    expectTypeOf(Result.fromPromise).toBeCallableWith(thenable);

    // @ts-expect-error a plain value is not a PromiseLike
    void Result.fromPromise(1);
  });
});

describe('Result.fromPromise with a promise of a Result', () => {
  it('keeps the Result as the value', () => {
    expectTypeOf(Result.fromPromise(promisedText)).toEqualTypeOf<AsyncResult<SyncResult<string, 'promised'>, never>>();
    expectTypeOf(Result.fromPromise(asyncNumber)).toEqualTypeOf<AsyncResult<SyncResult<number, 'late'>, never>>();
  });

  it('adds only the error of onReject', () => {
    expectTypeOf(Result.fromPromise(promisedText, () => 'rejected')).toEqualTypeOf<AsyncResult<SyncResult<string, 'promised'>, 'rejected'>>();
  });

  it('flatMap chains the Result', () => {
    expectTypeOf(Result.fromPromise(promisedText).flatMap((inner) => inner)).toEqualTypeOf<AsyncResult<string, 'promised'>>();
  });
});

describe('Result.fromNullable', () => {
  it('strips the nullish part of the value', () => {
    expectTypeOf(Result.fromNullable(maybeText, () => new Error())).toEqualTypeOf<SyncResult<string, Error>>();
  });

  it('with a callback returning an array gives a mutable array error', () => {
    expectTypeOf(Result.fromNullable(maybeText, () => ['missing'])).toEqualTypeOf<SyncResult<string, ['missing']>>();
  });

  it('rejects an error that is not a function', () => {
    // @ts-expect-error the error has to be computed by a function
    expectTypeOf(Result.fromNullable(maybeText, new Error())).toBeObject();
  });

  it('with an async callback gives a Result, since the callback only runs for a missing value', () => {
    expectTypeOf(Result.fromNullable(maybeText, () => Promise.resolve(new Error()))).toEqualTypeOf<ResultEither<string, Error>>();
  });
});

describe('Result statics', () => {
  it('exposes the same constructors as the core', () => {
    expectTypeOf(Result.ok).toEqualTypeOf(coreOk);
    expectTypeOf(Result.err).toEqualTypeOf(coreErr);
  });
});

describe('Result.all', () => {
  it('gives a Result of a tuple of the values', () => {
    expectTypeOf(Result.all([
      coreOk(1),
      coreErr('x' as const),
    ])).toEqualTypeOf<SyncResult<[number, never], 'x'>>();
  });

  it('gives a Result of a record of the values', () => {
    expectTypeOf(Result.all({
      first: coreOk(1),
      second: coreOk('text'),
    })).toEqualTypeOf<SyncResult<{
      first: number;
      second: string;
    }, never>>();
  });

  it('gives a Result of an empty tuple for an empty array', () => {
    expectTypeOf(Result.all([])).toEqualTypeOf<SyncResult<[], never>>();
  });

  it('gives an AsyncResult when a member is an AsyncResult', () => {
    expectTypeOf(Result.all({
      first: coreOk(1),
      second: asyncNumber,
    })).toEqualTypeOf<AsyncResult<{
      first: number;
      second: number;
    }, 'late'>>();
  });

  it('gives an AsyncResult when a member is a promise of a Result', () => {
    expectTypeOf(Result.all([
      coreOk(1),
      promisedText,
    ])).toEqualTypeOf<AsyncResult<[number, string], 'promised'>>();
  });

  it('accumulates the errors of the members', () => {
    expectTypeOf(Result.all([
      coreErr('a' as const),
      coreErr('b' as const),
    ])).toEqualTypeOf<SyncResult<[never, never], 'a' | 'b'>>();
  });

  it('gives a Result of an array for an array of Results', () => {
    expectTypeOf(Result.all(numbers)).toEqualTypeOf<SyncResult<number[], 'x'>>();
    expectTypeOf(Result.all(asyncNumbers)).toEqualTypeOf<AsyncResult<number[], 'x'>>();
  });

  it('awaiting it gives a Result', async () => {
    expectTypeOf(await Result.all([asyncNumber])).toEqualTypeOf<SyncResult<[number], 'late'>>();
  });

  it('keeps the types of a then written inside the collection', () => {
    expectTypeOf(Result.all([
      coreOk(1),
      fetchHours().then((hours) => (hours > 0
        ? coreOk(hours)
        : coreErr('negative'))),
    ])).toEqualTypeOf<AsyncResult<[number, number], 'negative'>>();
    expectTypeOf(Result.all({
      hours: fetchHours().then((hours) => coreOk(hours)),
    })).toEqualTypeOf<AsyncResult<{
      hours: number;
    }, never>>();
  });

  it('rejects a member that is not a Result', () => {
    expectTypeOf(Result.all).toBeFunction();

    // @ts-expect-error a number is not a Result
    expectTypeOf(Result.all([1])).toBeObject();
  });
});

describe('Result.any', () => {
  it('keeps the types of a then written inside the collection', () => {
    expectTypeOf(Result.any([fetchHours().then((hours) => coreOk(hours))])).toEqualTypeOf<AsyncResult<number, [never]>>();
  });

  it('gives a Result of the union of the values and a tuple of the errors', () => {
    expectTypeOf(Result.any([
      coreOk(1),
      coreErr('x' as const),
    ])).toEqualTypeOf<SyncResult<number, [never, 'x']>>();
  });

  it('gives an AsyncResult when a member is pending', () => {
    expectTypeOf(Result.any([
      coreOk(1),
      asyncNumber,
    ])).toEqualTypeOf<AsyncResult<number, [never, 'late']>>();
  });

  it('gives a record of the errors for a record', () => {
    expectTypeOf(Result.any({
      first: coreErr('a' as const),
      second: coreOk('text'),
    })).toEqualTypeOf<SyncResult<string, {
      first: 'a';
      second: never;
    }>>();
  });

  it('gives a Result of never and an empty tuple for an empty array', () => {
    expectTypeOf(Result.any([])).toEqualTypeOf<SyncResult<never, []>>();
  });

  it('gives an array of the errors for an array of Results', () => {
    expectTypeOf(Result.any(numbers)).toEqualTypeOf<SyncResult<number, 'x'[]>>();
  });
});

describe('Result.validate', () => {
  it('gives the values of a tuple and an array of the errors', () => {
    expectTypeOf(Result.validate([
      coreOk(1),
      coreErr('x' as const),
      asyncNumber,
    ])).toEqualTypeOf<AsyncResult<[number, never, number], ('x' | 'late')[]>>();
  });

  it('gives the values of a record and a record of the errors of the members that can fail', () => {
    expectTypeOf(Result.validate({
      name: coreOk('Ada'),
      email: coreErr('invalid' as const),
      age: promisedText,
    })).toEqualTypeOf<AsyncResult<{
      name: string;
      email: never;
      age: string;
    }, {
      email?: 'invalid';
      age?: 'promised';
    }>>();
  });

  it('gives a never error when no member can fail', () => {
    expectTypeOf(Result.validate([coreOk(1)])).toEqualTypeOf<SyncResult<[number], never>>();
    expectTypeOf(Result.validate({ name: coreOk('Ada') })).toEqualTypeOf<SyncResult<{ name: string }, never>>();
  });

  it('gives an array of the errors for an array of Results', () => {
    expectTypeOf(Result.validate(numbers)).toEqualTypeOf<SyncResult<number[], 'x'[]>>();
  });

  it('keeps the types of a then written inside the collection', () => {
    expectTypeOf(Result.validate([fetchHours().then((hours) => coreOk(hours))])).toEqualTypeOf<AsyncResult<[number], never>>();
  });
});

describe('Result.partition', () => {
  it('keeps the types of a then written inside the list', () => {
    expectTypeOf(Result.partition([fetchHours().then((hours) => coreOk(hours))])).toEqualTypeOf<Promise<ResultPartition<number, never>>>();
  });

  it('gives a ResultPartition for settled members', () => {
    expectTypeOf(Result.partition([
      coreOk(1),
      coreErr('x' as const),
    ])).toEqualTypeOf<ResultPartition<number, 'x'>>();
    expectTypeOf(Result.partition(numbers)).toEqualTypeOf<ResultPartition<number, 'x'>>();
  });

  it('gives a promise of a ResultPartition when a member is pending', () => {
    expectTypeOf(Result.partition([
      coreOk(1),
      asyncNumber,
    ])).toEqualTypeOf<Promise<ResultPartition<number, 'late'>>>();
  });

  it('gives a ResultPartition or a promise of one for an array that might hold pending members', () => {
    expectTypeOf(Result.partition(eitherNumbers)).toEqualTypeOf<ResultPartition<number, 'x'> | Promise<ResultPartition<number, 'x'>>>();
    expectTypeOf(Result.partition(mixedNumbers)).toEqualTypeOf<ResultPartition<number, 'x' | 'y'> | Promise<ResultPartition<number, 'x' | 'y'>>>();
    expectTypeOf(Result.partition(asyncNumbers)).toEqualTypeOf<ResultPartition<number, 'x'> | Promise<ResultPartition<number, 'x'>>>();
  });

  it('has lists of values, errors and unknown causes', () => {
    expectTypeOf<ResultPartition<number, string>>().toEqualTypeOf<{
      ok: number[];
      err: string[];
      defect: unknown[];
    }>();
  });

  it('rejects a record', () => {
    expectTypeOf(Result.partition).toBeFunction();

    // @ts-expect-error partition takes a tuple or an array
    expectTypeOf(Result.partition(record)).toBeObject();
  });
});

describe('Result.fromJSON', () => {
  it('gives a Result of the types of the serialized Result', () => {
    expectTypeOf(Result.fromJSON(coreOk(1).toJSON())).toEqualTypeOf<SyncResult<number, never>>();
    expectTypeOf(Result.fromJSON(coreErr('x' as const).toJSON())).toEqualTypeOf<SyncResult<never, 'x'>>();
  });

  it('takes the types from explicit type arguments', () => {
    expectTypeOf(Result.fromJSON<string, Error>(coreErr(new Error('failed')).toJSON())).toEqualTypeOf<SyncResult<string, Error>>();
  });

  it('rejects a value that is not a ResultJSON', () => {
    expectTypeOf(Result.fromJSON).toBeFunction();

    // @ts-expect-error a string is not a serialized Result
    expectTypeOf(Result.fromJSON('text')).toBeObject();

    // @ts-expect-error unknown is not a serialized Result
    expectTypeOf(Result.fromJSON(anything)).toBeObject();
  });
});

describe('AllOk, AllErr and ResultCollection', () => {
  it('maps a tuple to its values and its errors', () => {
    expectTypeOf<AllOk<[SyncResult<number, 'a'>, SyncResult<string, 'b'>]>>().toEqualTypeOf<[number, string]>();
    expectTypeOf<AllErr<[SyncResult<number, 'a'>, SyncResult<string, 'b'>]>>().toEqualTypeOf<['a', 'b']>();
  });

  it('maps a record to its values and its errors', () => {
    expectTypeOf<AllOk<{ first: SyncResult<number, 'a'> }>>().toEqualTypeOf<{ first: number }>();
    expectTypeOf<AllErr<{ first: SyncResult<number, 'a'> }>>().toEqualTypeOf<{ first: 'a' }>();
  });

  it('removes the readonly modifier', () => {
    expectTypeOf<AllOk<readonly [SyncResult<number, 'a'>]>>().toEqualTypeOf<[number]>();
  });

  it('maps the members that can fail to their errors with ValidateErr', () => {
    expectTypeOf<ValidateErr<[SyncResult<number, 'a'>, SyncResult<string, never>]>>().toEqualTypeOf<'a'[]>();
    expectTypeOf<ValidateErr<{
      first: SyncResult<number, 'a'>;
      second: SyncResult<string, never>;
    }>>().toEqualTypeOf<{ first?: 'a' }>();
    expectTypeOf<ValidateErr<[SyncResult<number, never>]>>().toBeNever();
  });

  it('awaits a promise of a Result', () => {
    expectTypeOf<AllOk<[Promise<SyncResult<number, 'a'>>]>>().toEqualTypeOf<[number]>();
  });

  it('accepts arrays and records of Results', () => {
    expectTypeOf<readonly SyncResult<number, string>[]>().toExtend<ResultCollection>();
    expectTypeOf<Readonly<Record<string, AsyncResult<number, string>>>>().toExtend<ResultCollection>();
  });
});

describe('Optionals as input', () => {
  it('fromNullable unwraps the value type of an Optional', () => {
    expectTypeOf(Result.fromNullable(from(5), () => new Error('missing'))).toEqualTypeOf<SyncResult<number, Error>>();
    expectTypeOf(Result.fromNullable(some(null), () => 'missing' as const)).toEqualTypeOf<SyncResult<null, 'missing'>>();
    expectTypeOf(Result.fromNullable(none, () => 'missing' as const)).toEqualTypeOf<SyncResult<never, 'missing'>>();
  });

  it('fromNullable of a promise gives an AsyncResult', () => {
    expectTypeOf(Result.fromNullable(Promise.resolve(from(5)), () => 'missing' as const)).toEqualTypeOf<AsyncResult<number, 'missing'>>();
    expectTypeOf(Result.fromNullable(Promise.resolve(some(5)), () => 'missing' as const)).toEqualTypeOf<AsyncResult<number, 'missing'>>();
  });

  it('fromNullable keeps a Result as a value', () => {
    expectTypeOf(Result.fromNullable(coreOk(1), () => 'missing' as const)).toEqualTypeOf<SyncResult<SyncResult<number, never>, 'missing'>>();
  });

  it('PresentValue strips undefined, keeps null and unwraps Optionals', () => {
    expectTypeOf<PresentValue<string | undefined>>().toEqualTypeOf<string>();
    expectTypeOf<PresentValue<string | null>>().toEqualTypeOf<string | null>();
    expectTypeOf<PresentValue<Optional<number>>>().toEqualTypeOf<number>();
  });

  it('all, any and partition take Optional members', () => {
    expectTypeOf(Result.all([
      coreOk(1),
      some('a'),
    ])).toEqualTypeOf<SyncResult<[number, string], NoneError>>();
    expectTypeOf(Result.any([
      coreOk(1),
      some('a'),
    ])).toEqualTypeOf<SyncResult<number | string, [never, NoneError]>>();
    expectTypeOf(Result.partition([
      coreOk(1),
      some('a'),
    ])).toEqualTypeOf<ResultPartition<number | string, NoneError>>();
  });
});

describe('any becomes unknown', () => {
  it('turns any into unknown for the statics', () => {
    expectTypeOf(Result.try(returnAny)).toEqualTypeOf<SyncResult<unknown, never>>();
    expectTypeOf(Result.try(() => 1, returnAny)).toEqualTypeOf<SyncResult<number>>();
    expectTypeOf(Result.fromPromise(Promise.resolve(anyValue))).toEqualTypeOf<AsyncResult<unknown, never>>();
    expectTypeOf(Result.fromPromise(Promise.resolve(1), returnAny)).toEqualTypeOf<AsyncResult<number>>();
    expectTypeOf(Result.fromNullable(anyValue, returnAny)).toEqualTypeOf<SyncResult<unknown>>();
    expectTypeOf(Result.fromJSON(anyJSON)).toEqualTypeOf<SyncResult<unknown>>();
    expectTypeOf(Result.all([coreOk(1), anyValue])).toEqualTypeOf<SyncResult<[number, unknown]>>();
  });
});

describe('literal errors', () => {
  it('keeps a literal error returned by a mapper', () => {
    expectTypeOf(Result.try(() => 1, () => 'crashed')).toEqualTypeOf<SyncResult<number, 'crashed'>>();
    expectTypeOf(Result.fromPromise(Promise.resolve(1), () => 'rejected')).toEqualTypeOf<AsyncResult<number, 'rejected'>>();
    expectTypeOf(Result.fromNullable(maybeText, () => 'missing')).toEqualTypeOf<SyncResult<string, 'missing'>>();
  });
});

describe('Result.isResult', () => {
  it('narrows unknown to a settled or async Result', () => {
    if (Result.isResult(anything)) {
      expectTypeOf(anything).toEqualTypeOf<SyncResult<unknown> | AsyncResult<unknown>>();
    }
  });

  it('keeps the Result member of a union', () => {
    if (Result.isResult(resultOrText)) {
      expectTypeOf(resultOrText).toEqualTypeOf<SyncResult<number, 'x'>>();
    } else {
      expectTypeOf(resultOrText).toEqualTypeOf<string>();
    }
  });
});

function required<T, E>(value: T | null | undefined, error: E): SyncResult<T, E> {
  return Result.fromNullable(value, () => error);
}

function requiredLater<T, E>(value: Promise<T | null>, error: E): AsyncResult<T, E> {
  return Result.fromNullable(value, () => error);
}

function settled<T, E>(promise: Promise<T>, error: E): AsyncResult<T, E> {
  return Result.fromPromise(promise, () => error);
}

function captured<T>(run: () => T): SyncResult<T, never> {
  return Result.try(run);
}

function capturedWith<T, E>(run: () => T, error: E): SyncResult<T, E> {
  return Result.try(run, () => error);
}

function restored<T, E>(json: ResultJSON<T, E>): SyncResult<T, E> {
  return Result.fromJSON(json);
}

function combined<T, E>(results: readonly SyncResult<T, E>[]): SyncResult<T[], E> {
  return Result.all(results);
}

describe('generic code', () => {
  it('keeps a type parameter through the statics', () => {
    expectTypeOf(required(maybeText, 'missing')).toEqualTypeOf<SyncResult<string, string>>();
    expectTypeOf(requiredLater(Promise.resolve(maybeText ?? null), 'missing')).toEqualTypeOf<AsyncResult<string, string>>();
    expectTypeOf(settled(Promise.resolve(1), 'rejected')).toEqualTypeOf<AsyncResult<number, string>>();
    expectTypeOf(captured(read)).toEqualTypeOf<SyncResult<unknown, never>>();
    expectTypeOf(capturedWith(read, 'thrown')).toEqualTypeOf<SyncResult<unknown, string>>();
    expectTypeOf(restored(coreOk(1).toJSON())).toEqualTypeOf<SyncResult<number, never>>();
    expectTypeOf(combined(numbers)).toEqualTypeOf<SyncResult<number[], 'x'>>();
  });
});
