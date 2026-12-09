import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { NoneError } from '#lonad/internal/none-error';
import {
  none,
  some,
} from '#lonad/optional/optional-core';
import { PendingResult } from '#lonad/result/async-result';
import {
  defect,
  err,
  ok,
  type ResultJSON,
  type UnknownResult,
} from '#lonad/result/result-core';
import * as Result from '#lonad/result/result';
import {
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from '#test/support/arbitrary';

const FALSY_NON_NULLISH_VALUES: readonly unknown[] = [
  0,
  -0,
  '',
  false,
  Number.NaN,
  0n,
];

function hideAsThenable<T>(promise: Promise<T>): PromiseLike<T> {
  return {
    then: (onFulfilled, onRejected) => promise.then(onFulfilled, onRejected),
  };
}

class CodedError extends Error {
  readonly code = 'NOT_FOUND';

  toJSON(): { code: string } {
    return { code: this.code };
  }
}

describe('Result statics', () => {
  it('exposes all, any, err, fromJSON, fromNullable, fromPromise, isResult, ok, partition, try and validate', () => {
    expect(Object.keys(Result).toSorted()).toEqual([
      'all',
      'any',
      'err',
      'fromJSON',
      'fromNullable',
      'fromPromise',
      'isResult',
      'ok',
      'partition',
      'try',
      'validate',
    ]);
  });

  it('exposes the same ok and err as the core', () => {
    expect(Result.ok).toBe(ok);
    expect(Result.err).toBe(err);
  });

  it('creates an Ok and an Err', () => {
    expect(Result.ok(1)).toEqual(ok(1));
    expect(Result.err('failed')).toEqual(err('failed'));
  });
});

describe('Result.try', () => {
  const cause = new Error('boom');

  it('returns an Ok of the returned value', () => {
    expect(Result.try(() => 1)).toEqual(ok(1));
  });

  it('returns a pending Ok of the resolved value', async () => {
    const pending = Result.try(() => Promise.resolve(1));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(ok(1));
  });

  it('returns a Defect with the cause when the function throws', () => {
    const result = Result.try(() => {
      throw cause;
    });

    expect(result).toEqual(defect(cause));
  });

  it('returns a Defect with the cause when the promise rejects', async () => {
    const result = await Result.try(() => Promise.reject(cause));

    expect(result).toEqual(defect(cause));
  });

  it('does not call onThrow on success', async () => {
    const onThrow = vi.fn<() => string>(() => 'mapped');

    expect(Result.try(() => 1, onThrow)).toEqual(ok(1));
    expect(await Result.try(() => Promise.resolve(1), onThrow)).toEqual(ok(1));
    expect(onThrow).not.toHaveBeenCalled();
  });

  it('returns an Err of the mapped error when the function throws', () => {
    const onThrow = vi.fn<(thrown: unknown) => unknown[]>((thrown) => ['mapped', thrown]);
    const result = Result.try(() => {
      throw cause;
    }, onThrow);

    expect(result).toEqual(err(['mapped', cause]));
    expect(onThrow).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it('returns an Err of the mapped error when the promise rejects', async () => {
    const result = await Result.try(
      () => Promise.reject(cause),
      (thrown) => ['mapped', thrown],
    );

    expect(result).toEqual(err(['mapped', cause]));
  });

  it('returns a Defect of the new cause when onThrow throws', () => {
    const mapperCause = new Error('mapper');
    const result = Result.try(
      () => {
        throw cause;
      },
      () => {
        throw mapperCause;
      },
    );

    expect(result).toEqual(defect(mapperCause));
  });

  it('returns a Defect of the new cause when onThrow throws after a rejection', async () => {
    const mapperCause = new Error('mapper');
    const result = await Result.try(
      () => Promise.reject(cause),
      () => {
        throw mapperCause;
      },
    );

    expect(result).toEqual(defect(mapperCause));
  });
});

describe('Result.try with a function that returns a Result', () => {
  it('keeps the Result as the value', () => {
    expect(Result.try(() => ok(1))).toEqual(ok(ok(1)));
    expect(Result.try(() => err('failed'))).toEqual(ok(err('failed')));
  });

  it('waits for an AsyncResult and keeps the Result as the value', async () => {
    expect(await Result.try(() => err('failed').toAsync())).toEqual(ok(err('failed')));
  });

  it('chains the Result with flatMap', () => {
    expect(Result.try(() => err('failed')).flatMap((inner) => inner)).toEqual(err('failed'));
  });

  it('keeps an Optional as the value', () => {
    expect(Result.try(() => some(1)).unwrap()).toEqual(some(1));
  });

  it('does not pass a returned Defect to onThrow', () => {
    const cause = new Error('boom');
    const onThrow = vi.fn<() => string>(() => 'thrown');

    expect(Result.try(() => defect(cause), onThrow)).toEqual(ok(defect(cause)));
    expect(onThrow).not.toHaveBeenCalled();
  });
});

describe('Result.fromPromise', () => {
  const cause = new Error('boom');

  it('returns a PendingResult of an Ok for a resolved promise', async () => {
    const pending = Result.fromPromise(Promise.resolve(1));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(ok(1));
  });

  it('returns a PendingResult of a Defect with the reason for a rejected promise', async () => {
    const pending = Result.fromPromise(Promise.reject(cause));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(defect(cause));
  });

  it('does not call onReject for a resolved promise', async () => {
    const onReject = vi.fn<(reason: unknown) => string>(() => 'mapped');

    expect(await Result.fromPromise(Promise.resolve(1), onReject)).toEqual(ok(1));
    expect(onReject).not.toHaveBeenCalled();
  });

  it('returns an Err of the mapped reason for a rejected promise', async () => {
    const onReject = vi.fn<(reason: unknown) => unknown[]>((reason) => ['mapped', reason]);
    const pending = Result.fromPromise(Promise.reject(cause), onReject);

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(err(['mapped', cause]));
    expect(onReject).toHaveBeenCalledExactlyOnceWith(cause);
  });

  it('returns an Err of the resolved error when onReject returns a promise', async () => {
    const result = await Result.fromPromise(Promise.reject(cause), () => Promise.resolve('mapped'));

    expect(result).toEqual(err('mapped'));
  });

  it('returns a Defect of the new cause when onReject throws', async () => {
    const mapperCause = new Error('mapper');
    const result = await Result.fromPromise(Promise.reject(cause), () => {
      throw mapperCause;
    });

    expect(result).toEqual(defect(mapperCause));
  });

  it('returns a Defect of the new cause when onReject rejects', async () => {
    const mapperCause = new Error('mapper');
    const result = await Result.fromPromise(Promise.reject(cause), () => Promise.reject(mapperCause));

    expect(result).toEqual(defect(mapperCause));
  });

  it('accepts a promise-like that is not a Promise', async () => {
    const resolving = hideAsThenable(Promise.resolve(1));
    const rejecting = hideAsThenable(Promise.reject<number>(cause));
    const pending = Result.fromPromise(resolving);

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(ok(1));
    expect(await Result.fromPromise(rejecting)).toEqual(defect(cause));
  });

  it('keeps the Result a promise resolves to as the value', async () => {
    expect(await Result.fromPromise(Promise.resolve(ok(1)))).toEqual(ok(ok(1)));
    expect(await Result.fromPromise(Promise.resolve(err('failed')))).toEqual(ok(err('failed')));
  });

  it('keeps the Result of an AsyncResult as the value', async () => {
    expect(await Result.fromPromise(err('failed').toAsync())).toEqual(ok(err('failed')));
  });

  it('chains a promise of a Result with flatMap', async () => {
    expect(await Result.fromPromise(Promise.resolve(err('failed'))).flatMap((inner) => inner)).toEqual(err('failed'));
  });

  it('does not pass a Defect the promise resolved to to onReject', async () => {
    const onReject = vi.fn<() => string>(() => 'rejected');

    expect(await Result.fromPromise(Promise.resolve(defect(cause)), onReject)).toEqual(ok(defect(cause)));
    expect(onReject).not.toHaveBeenCalled();
  });

  it('chains like any other AsyncResult', async () => {
    const result = await Result.fromPromise(Promise.resolve(1)).map((value) => value + 1);

    expect(result).toEqual(ok(2));
  });
});

describe('Result.fromNullable', () => {
  it('returns an Err of the computed error for null', () => {
    expect(Result.fromNullable(null, () => 'missing')).toEqual(err('missing'));
  });

  it('returns an Err of the computed error for undefined', () => {
    expect(Result.fromNullable(undefined, () => 'missing')).toEqual(err('missing'));
  });

  for (const value of FALSY_NON_NULLISH_VALUES) {
    it(`returns an Ok for the falsy value ${String(value)}`, () => {
      const onNullish = vi.fn<() => string>(() => 'missing');

      expect(Result.fromNullable(value, onNullish)).toEqual(ok(value));
      expect(onNullish).not.toHaveBeenCalled();
    });
  }

  it('returns an Ok for an object without calling onNullish', () => {
    const value = {
      count: 1,
    };
    const onNullish = vi.fn<() => string>(() => 'missing');

    expect(Result.fromNullable(value, onNullish)).toEqual(ok(value));
    expect(onNullish).not.toHaveBeenCalled();
  });

  it('returns a Defect when onNullish throws', () => {
    const cause = new Error('boom');
    const result = Result.fromNullable(null, () => {
      throw cause;
    });

    expect(result).toEqual(defect(cause));
  });

  it('returns a pending Err when onNullish returns a promise', async () => {
    const pending = Result.fromNullable(undefined, () => Promise.resolve('missing'));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(err('missing'));
  });

  it('returns a Defect when the promise of onNullish rejects', async () => {
    const cause = new Error('boom');
    const result = await Result.fromNullable(null, () => Promise.reject(cause));

    expect(result).toEqual(defect(cause));
  });

  it('returns a pending Ok for a present value when onNullish is an async function', async () => {
    const pending = Result.fromNullable(5, async () => Promise.resolve(new Error('missing')));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(ok(5));
  });
});

const failure = new Error('failure');
const UNHANDLED_REJECTION_TURNS = 5;

function notAResult(): UnknownResult;
function notAResult(): unknown {
  return 5;
}

function aSet(): readonly UnknownResult[];
function aSet(): unknown {
  return new Set([err('boom')]);
}

function pendingForever(): Promise<UnknownResult> {
  return new Promise(() => undefined);
}

function parseJSON(text: string): ResultJSON<unknown, unknown>;
function parseJSON(text: string): unknown {
  const parsed: unknown = JSON.parse(text);

  return parsed;
}

function invalidJSON(): ResultJSON<unknown, unknown>;
function invalidJSON(): unknown {
  return undefined;
}

function waitForMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe('Result.all', () => {
  it('returns an Ok of the values of a tuple, in order', () => {
    const result = Result.all([
      ok(1),
      ok('two'),
      ok(undefined),
    ]);

    expect(result).not.toBeInstanceOf(PendingResult);
    expect(result).toEqual(ok([
      1,
      'two',
      undefined,
    ]));
  });

  it('returns an Ok of the values of a record with the same keys', () => {
    const result = Result.all({
      first: ok(1),
      second: ok('two'),
    });

    expect(result).toEqual(ok({
      first: 1,
      second: 'two',
    }));
    expect(Object.keys(result.unwrap())).toEqual([
      'first',
      'second',
    ]);
  });

  it('returns an Ok of an empty array for an empty tuple', () => {
    expect(Result.all([])).toEqual(ok([]));
  });

  it('returns an Ok of an empty record for an empty record', () => {
    expect(Result.all({})).toEqual(ok({}));
  });

  it('returns the first Err in member order', () => {
    expect(Result.all([
      ok(1),
      err('first'),
      err('second'),
    ])).toEqual(err('first'));
  });

  it('returns the first Defect in member order', () => {
    expect(Result.all([
      ok(1),
      defect(failure),
      err('second'),
    ])).toEqual(defect(failure));
    expect(Result.all([
      err('first'),
      defect(failure),
    ])).toEqual(err('first'));
  });

  it('returns the first failure of a record in key order', () => {
    expect(Result.all({
      first: ok(1),
      second: err('second'),
      third: err('third'),
    })).toEqual(err('second'));
  });

  it('returns a PendingResult when a member is a promise', async () => {
    const result = Result.all([
      ok(1),
      Promise.resolve(ok(2)),
    ]);

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok([
      1,
      2,
    ]));
  });

  it('returns a PendingResult when a member is an AsyncResult', async () => {
    const result = Result.all({
      sync: ok(1),
      pending: ok(2).toAsync(),
    });

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok({
      sync: 1,
      pending: 2,
    }));
  });

  it('returns the first failure in member order when members are pending', async () => {
    expect(await Result.all([
      Promise.resolve(ok(1)),
      err('first').toAsync(),
      err('second'),
    ])).toEqual(err('first'));
    expect(await Result.all([
      ok(1),
      Promise.resolve(err('late')),
      defect(failure),
    ])).toEqual(err('late'));
  });

  it('waits for every member before settling', async () => {
    const result = Result.all([
      err('first'),
      new PendingResult(new Promise<UnknownResult>((resolve) => {
        setTimeout(() => {
          resolve(ok(2));
        }, 1);
      })),
    ]);

    expect(await result).toEqual(err('first'));
  });

  it('returns a Defect with the reason when a member promise rejects', async () => {
    const result = Result.all([
      ok(1),
      Promise.reject(failure),
    ]);

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(defect(failure));
  });

  it('returns a Defect with a TypeError when a member is not a Result', () => {
    expect(Result.all([
      ok(1),
      notAResult(),
    ])).toEqual(defect(expect.any(TypeError)));
  });

  it('returns a Defect with a TypeError when a member promise resolves to something else', async () => {
    const result = await Result.all([
      ok(1),
      Promise.resolve(notAResult()),
    ]);

    expect(result).toEqual(defect(expect.any(TypeError)));
  });

  it('returns the Defect of a member that is not a Result before a later Err', () => {
    expect(Result.all([
      notAResult(),
      err('later'),
    ])).toEqual(defect(expect.any(TypeError)));
  });

  it('does not trigger an unhandled rejection for a rejecting member', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const results = [
      Result.all([
        ok(1),
        Promise.reject(new Error('all')),
      ]),
      Result.all({
        first: Promise.reject(new Error('record')),
      }),
    ];

    for (let turn = 0; turn < UNHANDLED_REJECTION_TURNS; turn += 1) {
      await waitForMacrotask();
    }

    process.off('unhandledRejection', onUnhandledRejection);

    for (const result of results) {
      expect(result).toBeInstanceOf(PendingResult);
    }

    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });

  it('matches the first failure of a sequential chain over seeded samples', async () => {
    const samples = getSamples(buildValueArbitrary(), {
      count: DEFAULT_SAMPLE_COUNT,
      seed: DEFAULT_SEED,
    });

    for (const sample of samples) {
      const members: UnknownResult[] = [
        ok(sample),
        err(sample),
        defect(sample),
      ];

      expect(Result.all(members)).toEqual(err(sample));
      expect(await Result.all(members.map((member) => Promise.resolve(member)))).toEqual(err(sample));
    }
  });

  it('checks the symbol keys of a record', () => {
    const key = Symbol('key');

    expect(Result.all({
      first: ok(1),
      [key]: err('symbol'),
    })).toEqual(err('symbol'));
    expect(Result.all({
      first: ok(1),
      [key]: ok(2),
    })).toEqual(ok({
      first: 1,
      [key]: 2,
    }));
  });

  it('gives a Defect for a hole in a sparse array', () => {
    const sparse: UnknownResult[] = [ok(1)];

    sparse[2] = ok(3);

    expect(Result.all(sparse).isDefect()).toBe(true);
  });

  it('gives a Defect with a TypeError for a Set', () => {
    const result = Result.all(aSet());

    expect(result.isDefect() && result.cause).toBeInstanceOf(TypeError);
  });

  it('does not wait for the members after the first Err', async () => {
    expect(await Result.all([
      Promise.resolve(err('first')),
      pendingForever(),
    ])).toEqual(err('first'));
  });
});

describe('Result.any', () => {
  it('returns the first Ok in member order', () => {
    const result = Result.any([
      err('first'),
      ok(2),
      ok(3),
    ]);

    expect(result).not.toBeInstanceOf(PendingResult);
    expect(result).toEqual(ok(2));
  });

  it('returns an Ok before a Defect that comes first', () => {
    expect(Result.any([
      defect(failure),
      ok(2),
    ])).toEqual(ok(2));
  });

  it('returns the first Defect when there is no Ok', () => {
    expect(Result.any([
      err('first'),
      defect(failure),
      defect(new Error('second')),
    ])).toEqual(defect(failure));
  });

  it('returns an Err of all the errors of a tuple when every member is an Err', () => {
    expect(Result.any([
      err('first'),
      err('second'),
    ])).toEqual(err([
      'first',
      'second',
    ]));
  });

  it('returns an Err of all the errors of a record with the same keys', () => {
    expect(Result.any({
      first: err('first'),
      second: err('second'),
    })).toEqual(err({
      first: 'first',
      second: 'second',
    }));
  });

  it('returns the first Ok of a record in key order', () => {
    expect(Result.any({
      first: err('first'),
      second: ok(2),
      third: ok(3),
    })).toEqual(ok(2));
  });

  it('returns an Err of an empty array for an empty tuple', () => {
    expect(Result.any([])).toEqual(err([]));
  });

  it('returns an Err of an empty record for an empty record', () => {
    expect(Result.any({})).toEqual(err({}));
  });

  it('returns a PendingResult when a member is pending', async () => {
    const result = Result.any([
      err('first'),
      Promise.resolve(ok(2)),
    ]);

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok(2));
  });

  it('collects every error when members are pending', async () => {
    expect(await Result.any([
      err('first').toAsync(),
      Promise.resolve(err('second')),
    ])).toEqual(err([
      'first',
      'second',
    ]));
  });

  it('returns the first Ok in member order, not in settling order', async () => {
    const slow = new PendingResult(new Promise<UnknownResult>((resolve) => {
      setTimeout(() => {
        resolve(ok('slow'));
      }, 1);
    }));

    expect(await Result.any([
      slow,
      ok('fast'),
    ])).toEqual(ok('slow'));
  });

  it('returns a Defect with the reason when a member promise rejects and no member is Ok', async () => {
    const result = Result.any([
      err('first'),
      Promise.reject(failure),
    ]);

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(defect(failure));
  });

  it('returns an Ok when a member promise rejects and another member is Ok', async () => {
    expect(await Result.any([
      Promise.reject(failure),
      ok(2),
    ])).toEqual(ok(2));
  });

  it('returns a Defect with a TypeError when a member is not a Result', () => {
    expect(Result.any([
      err('first'),
      notAResult(),
    ])).toEqual(defect(expect.any(TypeError)));
  });

  it('returns a Defect with a TypeError when a member promise resolves to something else', async () => {
    const result = await Result.any([
      err('first'),
      Promise.resolve(notAResult()),
    ]);

    expect(result).toEqual(defect(expect.any(TypeError)));
  });

  it('does not trigger an unhandled rejection for a rejecting member', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const results = [
      Result.any([
        err('first'),
        Promise.reject(new Error('any')),
      ]),
      Result.any({
        first: Promise.reject(new Error('record')),
      }),
    ];

    for (let turn = 0; turn < UNHANDLED_REJECTION_TURNS; turn += 1) {
      await waitForMacrotask();
    }

    process.off('unhandledRejection', onUnhandledRejection);

    for (const result of results) {
      expect(result).toBeInstanceOf(PendingResult);
    }

    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });

  it('does not wait for the members after the first Ok', async () => {
    expect(await Result.any([
      Promise.resolve(ok(1)),
      pendingForever(),
    ])).toEqual(ok(1));
  });
});

describe('Result.validate', () => {
  it('returns an Ok of the values in the same shape when every member is an Ok', () => {
    const key = Symbol('key');

    expect(Result.validate([
      ok(1),
      ok('two'),
    ])).toEqual(ok([
      1,
      'two',
    ]));
    expect(Result.validate({
      first: ok(1),
      [key]: ok(2),
    })).toEqual(ok({
      first: 1,
      [key]: 2,
    }));
  });

  it('returns an Ok of an empty array and an empty record for empty collections', () => {
    expect(Result.validate([])).toEqual(ok([]));
    expect(Result.validate({})).toEqual(ok({}));
  });

  it('returns an Err of every error of an array, in member order', () => {
    expect(Result.validate([
      err('first'),
      ok(1),
      err('second'),
    ])).toEqual(err([
      'first',
      'second',
    ]));
  });

  it('returns an Err of a record with the keys of the members that failed', () => {
    const key = Symbol('key');
    const result = Result.validate({
      name: ok('Ada'),
      email: err('invalid email'),
      [key]: err('symbol'),
    });

    expect(result).toEqual(err({
      email: 'invalid email',
      [key]: 'symbol',
    }));
    expect(result.isErr() && Object.hasOwn(result.error, 'name')).toBe(false);
  });

  it('counts None as an Err of a NoneError', () => {
    expect(Result.validate([
      some(1),
      none,
    ])).toEqual(err([new NoneError()]));
  });

  it('returns the first Defect and stops there', () => {
    expect(Result.validate([
      err('first'),
      defect(failure),
      notAResult(),
    ])).toEqual(defect(failure));
  });

  it('returns a Defect with a TypeError for a member that is not a Result', () => {
    const result = Result.validate([notAResult()]);

    expect(result.isDefect() && result.cause).toBeInstanceOf(TypeError);
  });

  it('returns a PendingResult when a member is pending', async () => {
    const result = Result.validate({
      name: Promise.resolve(err('slow')),
      email: err('fast'),
    });

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(err({
      name: 'slow',
      email: 'fast',
    }));
  });

  it('gives a Defect when a pending member rejects', async () => {
    expect(await Result.validate([
      err('first'),
      Promise.reject(failure),
    ])).toEqual(defect(failure));
  });

  it('does not wait for the members after the first Defect', async () => {
    expect(await Result.validate([
      Promise.resolve(defect(failure)),
      pendingForever(),
    ])).toEqual(defect(failure));
  });
});

describe('Result.partition', () => {
  it('sorts the values, errors and causes of the members, in member order', () => {
    const second = new Error('second');
    const partitioned = Result.partition([
      ok(1),
      err('first'),
      defect(failure),
      ok(2),
      err('second'),
      defect(second),
    ]);

    expect(partitioned).toEqual({
      ok: [
        1,
        2,
      ],
      err: [
        'first',
        'second',
      ],
      defect: [
        failure,
        second,
      ],
    });
  });

  it('returns three empty lists for an empty array', () => {
    expect(Result.partition([])).toEqual({
      ok: [],
      err: [],
      defect: [],
    });
  });

  it('keeps undefined values and causes', () => {
    expect(Result.partition([
      ok(undefined),
      err(undefined),
      defect(undefined),
    ])).toEqual({
      ok: [undefined],
      err: [undefined],
      defect: [undefined],
    });
  });

  it('returns a promise when a member is pending', async () => {
    const partitioned = Result.partition([
      ok(1),
      Promise.resolve(err('late')),
      defect(failure).toAsync(),
    ]);

    expect(partitioned).toBeInstanceOf(Promise);
    expect(await partitioned).toEqual({
      ok: [1],
      err: ['late'],
      defect: [failure],
    });
  });

  it('counts a rejecting member as a defect with its reason', async () => {
    const partitioned = await Result.partition([
      ok(1),
      Promise.reject(failure),
    ]);

    expect(partitioned).toEqual({
      ok: [1],
      err: [],
      defect: [failure],
    });
  });

  it('counts a member that is not a Result as a defect with a TypeError', async () => {
    const synced = Result.partition([notAResult()]);
    const asynced = await Result.partition([Promise.resolve(notAResult())]);

    expect(synced.defect).toEqual([expect.any(TypeError)]);
    expect(asynced.defect).toEqual([expect.any(TypeError)]);
  });

  it('does not trigger an unhandled rejection for a rejecting member', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const partitioned = Result.partition([Promise.reject(new Error('partition'))]);

    for (let turn = 0; turn < UNHANDLED_REJECTION_TURNS; turn += 1) {
      await waitForMacrotask();
    }

    process.off('unhandledRejection', onUnhandledRejection);

    expect(partitioned).toBeInstanceOf(Promise);
    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });
});

describe('Result.fromJSON', () => {
  const samples = getSamples(buildValueArbitrary(), {
    count: DEFAULT_SAMPLE_COUNT,
    seed: DEFAULT_SEED,
  });

  it('reads an Ok, an Err and a Defect', () => {
    expect(Result.fromJSON({
      kind: 'ok',
      value: 1,
    })).toEqual(ok(1));
    expect(Result.fromJSON({
      kind: 'err',
      error: 'failed',
      errorIsError: false,
    })).toEqual(err('failed'));
    expect(Result.fromJSON({
      kind: 'defect',
      cause: 'text',
      causeIsError: false,
    })).toEqual(defect('text'));
  });

  it('reads a missing field as undefined', () => {
    expect(Result.fromJSON(parseJSON(JSON.stringify(ok(undefined))))).toEqual(ok(undefined));
    expect(Result.fromJSON(parseJSON(JSON.stringify(err(undefined))))).toEqual(err(undefined));
    expect(Result.fromJSON(parseJSON(JSON.stringify(defect(undefined))))).toEqual(defect(undefined));
  });

  it('reads a Defect without causeIsError as a Defect of the cause as it is', () => {
    expect(Result.fromJSON(parseJSON('{"kind":"defect","cause":{"message":"text"}}'))).toEqual(defect({
      message: 'text',
    }));
  });

  it('rebuilds an Error cause with the same name, message and stack', () => {
    const original = new RangeError('range');
    const restored = Result.fromJSON(parseJSON(JSON.stringify(defect(original))));

    expect(restored.isDefect()).toBe(true);
    expect(restored.isDefect() && restored.cause).toBeInstanceOf(Error);
    expect(restored.isDefect() && restored.cause).toHaveProperty('name', 'RangeError');
    expect(restored.isDefect() && restored.cause).toHaveProperty('message', 'range');
    expect(restored.isDefect() && restored.cause).toHaveProperty('stack', original.stack);
  });

  it('reads an Err without errorIsError as an Err of the error as it is', () => {
    expect(Result.fromJSON(parseJSON('{"kind":"err","error":{"message":"text"}}'))).toEqual(err({
      message: 'text',
    }));
  });

  it('rebuilds an Error of an Err with the same name, message and stack', () => {
    const original = new RangeError('range');
    const restored = Result.fromJSON(parseJSON(JSON.stringify(err(original))));

    expect(restored.isErr()).toBe(true);
    expect(restored.isErr() && restored.error).toBeInstanceOf(Error);
    expect(restored.isErr() && restored.error).toHaveProperty('name', 'RangeError');
    expect(restored.isErr() && restored.error).toHaveProperty('message', 'range');
    expect(restored.isErr() && restored.error).toHaveProperty('stack', original.stack);
  });

  it('gives back what the toJSON method of an Error returned', () => {
    const notFound = new CodedError('missing');

    expect(Result.fromJSON(parseJSON(JSON.stringify(err(notFound))))).toEqual(err({ code: 'NOT_FOUND' }));
    expect(Result.fromJSON(parseJSON(JSON.stringify(defect(notFound))))).toEqual(defect({ code: 'NOT_FOUND' }));
  });

  it('keeps an error flagged as an Error as it is when it is not a serialized error', () => {
    expect(Result.fromJSON(parseJSON('{"kind":"err","error":"text","errorIsError":true}'))).toEqual(err('text'));
  });

  it('keeps a cause flagged as an Error as it is when it is not a serialized error', () => {
    expect(Result.fromJSON(parseJSON('{"kind":"defect","cause":"text","causeIsError":true}'))).toEqual(defect('text'));
  });

  it('round-trips seeded samples through JSON', () => {
    for (const sample of samples) {
      for (const original of [
        ok(sample),
        err(sample),
        defect(sample),
      ]) {
        const first = Result.fromJSON(parseJSON(JSON.stringify(original)));
        const second = Result.fromJSON(parseJSON(JSON.stringify(first)));

        expect(second).toEqual(first);
        expect(first.toJSON()).toEqual(parseJSON(JSON.stringify(original)));
      }
    }
  });

  it('returns a Defect with a TypeError for something that is not a serialized Result', () => {
    const invalid: readonly string[] = [
      'null',
      '1',
      '"ok"',
      'true',
      '{}',
      '[]',
      '{"kind":"unknown"}',
      '{"kind":1}',
      '{"value":1}',
    ];

    for (const text of invalid) {
      expect(Result.fromJSON(parseJSON(text))).toEqual(defect(expect.any(TypeError)));
    }

    expect(Result.fromJSON(invalidJSON())).toEqual(defect(expect.any(TypeError)));
  });

  it('gives a Defect for a kind that is inherited', () => {
    expect(Reflect.apply(Result.fromJSON, undefined, [Object.create({ kind: 'ok' })])).toEqual(defect(expect.any(TypeError)));
  });
});

describe('Result.isResult', () => {
  it('accepts every settled variant', () => {
    expect(Result.isResult(ok(1))).toBe(true);
    expect(Result.isResult(err('failed'))).toBe(true);
    expect(Result.isResult(defect(new Error('boom')))).toBe(true);
  });

  it('accepts an AsyncResult', () => {
    expect(Result.isResult(Result.fromPromise(Promise.resolve(1)))).toBe(true);
    expect(Result.isResult(ok(1).map((value) => Promise.resolve(value)))).toBe(true);
  });

  it('accepts what awaiting a Result gives', async () => {
    expect(Result.isResult(await Result.fromPromise(Promise.resolve(1)))).toBe(true);
  });

  it('rejects Optionals, promises and plain values', () => {
    const rejected: readonly unknown[] = [
      some(1),
      none,
      Promise.resolve(ok(1)),
      hideAsThenable(Promise.resolve(1)),
      {
        kind: 'ok',
        value: 1,
      },
      null,
      undefined,
      1,
    ];

    for (const value of rejected) {
      expect(Result.isResult(value)).toBe(false);
    }
  });
});

describe('Optionals as input', () => {
  const cause = new Error('boom');

  it('fromNullable keeps a Result as a value', () => {
    expect(Result.fromNullable(err('failed'), () => 'missing')).toEqual(ok(err('failed')));
  });

  it('fromNullable lifts a promise to an AsyncResult', async () => {
    const present = Result.fromNullable(Promise.resolve(5), () => 'missing');
    const missing = Result.fromNullable(Promise.resolve(null), () => 'missing');

    expect(present).toBeInstanceOf(PendingResult);
    expect(await present).toEqual(ok(5));
    expect(await missing).toEqual(err('missing'));
  });

  it('fromNullable unwraps a pending Optional', async () => {
    expect(await Result.fromNullable(Promise.resolve(some(5)), () => 'missing')).toEqual(ok(5));
    expect(await Result.fromNullable(Promise.resolve(none), () => 'missing')).toEqual(err('missing'));
  });

  it('fromNullable gives a Defect for a rejecting promise', async () => {
    expect(await Result.fromNullable(Promise.reject(cause), () => 'missing')).toEqual(defect(cause));
  });

  it('fromNullable waits for an async onNullish after a pending None', async () => {
    expect(await Result.fromNullable(Promise.resolve(none), async () => Promise.resolve('missing'))).toEqual(err('missing'));
  });

  it('fromNullable unwraps a Some without calling onNullish', () => {
    const onNullish = vi.fn<() => string>(() => 'missing');

    expect(Result.fromNullable(some(5), onNullish).map((value) => value)).toEqual(ok(5));
    expect(onNullish).not.toHaveBeenCalled();
  });

  it('fromNullable keeps null and undefined inside a Some', () => {
    expect(Result.fromNullable(some(null), () => 'missing')).toEqual(ok(null));
    expect(Result.fromNullable(some(undefined), () => 'missing')).toEqual(ok(undefined));
  });

  it('fromNullable calls onNullish for None', () => {
    expect(Result.fromNullable(none, () => 'missing')).toEqual(err('missing'));
  });

  it('fromNullable gives a Defect when onNullish throws for None', () => {
    expect(Result.fromNullable(none, () => {
      throw cause;
    })).toEqual(defect(cause));
  });

  it('fromNullable returns a pending Ok for a Some when onNullish is an async function', async () => {
    const pending = Result.fromNullable(some(5), async () => Promise.resolve('missing'));

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(ok(5));
  });

  it('all counts a Some as an Ok and None as an Err of a NoneError', async () => {
    expect(Result.all([
      ok(1),
      some(2),
    ])).toEqual(ok([
      1,
      2,
    ]));

    const result = await Result.all({
      first: ok(1),
      second: Promise.resolve(none),
    });

    expect(result.isErr() && result.error).toBeInstanceOf(NoneError);
  });

  it('any takes a Some as the first success', () => {
    expect(Result.any([
      err('failed'),
      some(2),
    ])).toEqual(ok(2));
  });

  it('partition sorts a Some as a value and None as a NoneError', () => {
    const buckets = Result.partition([
      some(1),
      none,
    ]);

    expect(buckets.ok).toEqual([1]);
    expect(buckets.err).toHaveLength(1);
    expect(buckets.err[0]).toBeInstanceOf(NoneError);
  });
});

describe('laws for the statics', () => {
  const samples = getSamples(buildValueArbitrary(), {
    count: DEFAULT_SAMPLE_COUNT,
    seed: DEFAULT_SEED,
  });
  const transforms: readonly ((value: unknown) => unknown)[] = [
    (value) => [value],
    (value) => ok(value),
    (value) => err(value),
    (value) => defect(value),
    (value) => some(value),
    () => none,
    () => undefined,
  ];

  it('agrees try with map on an Ok', () => {
    for (const sample of samples) {
      for (const transform of transforms) {
        expect(Result.try(() => transform(sample))).toEqual(ok(sample).map(transform));
      }
    }
  });

  it('agrees fromPromise with map on an Ok', async () => {
    for (const sample of samples) {
      for (const transform of transforms) {
        const direct = await Result.fromPromise(Promise.resolve(sample).then(transform));
        const mapped = await Result.fromPromise(Promise.resolve(sample)).map(transform);

        expect(direct).toEqual(mapped);
      }
    }
  });

  it('agrees all with zip for two members', () => {
    const members: readonly UnknownResult[] = [
      ok('first'),
      err('first'),
      defect('first'),
    ];

    for (const first of members) {
      for (const second of members) {
        expect(Result.all([
          first,
          second,
        ])).toEqual(first.zip(second));
      }
    }
  });
});
