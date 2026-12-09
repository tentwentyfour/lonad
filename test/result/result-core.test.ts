import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { NoneError } from '#lonad/internal/none-error';
import { UnwrapError } from '#lonad/internal/unwrap-error';
import {
  isOptional,
  none,
  some,
} from '#lonad/optional/optional-core';
import { PendingResult } from '#lonad/result/async-result';
import {
  attempt,
  Defect,
  defect,
  Err,
  err,
  expectResult,
  isResult,
  Ok,
  ok,
  type ResultLike,
  type SyncResult,
  type UnknownResult,
} from '#lonad/result/result-core';
import {
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from '#test/support/arbitrary';

interface ChainSpec<Produced = unknown> {
  name: string;
  active: UnknownResult;
  skipped: UnknownResult[];
  expected: UnknownResult;
  produce: () => Produced;
  invoke(receiver: UnknownResult, callback: (input: unknown) => Produced | PromiseLike<Produced>): unknown;
}

const cause = new Error('boom');
const SKIPPED_NOT_AN_OK: UnknownResult[] = [
  err('failed'),
  defect(cause),
];
const SKIPPED_NOT_AN_ERR: UnknownResult[] = [
  ok(1),
  defect(cause),
];
const SKIPPED_NOT_A_DEFECT: UnknownResult[] = [
  ok(1),
  err('failed'),
];
const TRANSFORMS: readonly ((value: unknown) => unknown)[] = [
  wrap,
  describeValue,
  (value) => ok(value),
  (value) => err(value),
  (value) => defect(value),
  (value) => some(value),
  () => none,
  () => undefined,
  () => null,
];
const OTHERS: readonly UnknownResult[] = [
  ok('first'),
  ok('second'),
  err('first'),
  err('second'),
  defect('first'),
];

const CHAIN_SPECS: ChainSpec[] = [
  {
    name: 'map',
    active: ok(1),
    skipped: SKIPPED_NOT_AN_OK,
    expected: ok(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.map(callback),
  },
  {
    name: 'mapErr',
    active: err('failed'),
    skipped: SKIPPED_NOT_AN_ERR,
    expected: err(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.mapErr(callback),
  },
  defineSpec<UnknownResult>({
    name: 'flatMap',
    active: ok(1),
    skipped: SKIPPED_NOT_AN_OK,
    expected: ok(7),
    produce: () => ok(7),
    invoke: (receiver, callback) => receiver.flatMap(callback),
  }),
  defineSpec<boolean>({
    name: 'filter',
    active: ok(1),
    skipped: SKIPPED_NOT_AN_OK,
    expected: ok(1),
    produce: () => true,
    invoke: (receiver, callback) => receiver.filter(callback, () => 'rejected'),
  }),
  {
    name: 'tap',
    active: ok(1),
    skipped: SKIPPED_NOT_AN_OK,
    expected: ok(1),
    produce: () => 'ignored',
    invoke: (receiver, callback) => receiver.tap(callback),
  },
  defineSpec<UnknownResult>({
    name: 'flatTap',
    active: ok(1),
    skipped: SKIPPED_NOT_AN_OK,
    expected: ok(1),
    produce: () => ok('saved'),
    invoke: (receiver, callback) => receiver.flatTap(callback),
  }),
  {
    name: 'tapErr',
    active: err('failed'),
    skipped: SKIPPED_NOT_AN_ERR,
    expected: err('failed'),
    produce: () => 'ignored',
    invoke: (receiver, callback) => receiver.tapErr(callback),
  },
  {
    name: 'tapDefect',
    active: defect(cause),
    skipped: SKIPPED_NOT_A_DEFECT,
    expected: defect(cause),
    produce: () => 'ignored',
    invoke: (receiver, callback) => receiver.tapDefect(callback),
  },
  {
    name: 'recover',
    active: err('failed'),
    skipped: SKIPPED_NOT_AN_ERR,
    expected: ok(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.recover(callback),
  },
  {
    name: 'recoverIf',
    active: err('failed'),
    skipped: SKIPPED_NOT_AN_ERR,
    expected: ok(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.recoverIf(() => true, callback),
  },
  defineSpec<UnknownResult>({
    name: 'orElse',
    active: err('failed'),
    skipped: SKIPPED_NOT_AN_ERR,
    expected: ok(7),
    produce: () => ok(7),
    invoke: (receiver, callback) => receiver.orElse(callback),
  }),
  {
    name: 'recoverDefect',
    active: defect(cause),
    skipped: SKIPPED_NOT_A_DEFECT,
    expected: ok(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.recoverDefect(callback),
  },
  {
    name: 'catchDefect',
    active: defect(cause),
    skipped: SKIPPED_NOT_A_DEFECT,
    expected: err(7),
    produce: () => 7,
    invoke: (receiver, callback) => receiver.catchDefect(callback),
  },
];

const ERROR_SIDE_SPECS = CHAIN_SPECS.filter((spec) => [
  'mapErr',
  'tapErr',
  'recover',
  'recoverIf',
  'orElse',
].includes(spec.name));

const EFFECT_SPECS = CHAIN_SPECS.filter((spec) => [
  'tap',
  'tapErr',
  'tapDefect',
].includes(spec.name));

function defineSpec<Produced>(spec: ChainSpec<Produced>): ChainSpec {
  return spec;
}

function returnNotAResult(): UnknownResult;
function returnNotAResult(): unknown {
  return 5;
}

function resolveNotAResult(): Promise<UnknownResult>;
function resolveNotAResult(): unknown {
  return Promise.resolve(5);
}

interface Gate {
  promise: Promise<void>;
  open: () => void;
}

function createGate(): Gate {
  let openGate: (() => void) | undefined;
  const promise = new Promise<void>((resolve) => {
    openGate = resolve;
  });

  return {
    promise,
    open() {
      openGate?.();
    },
  };
}

function wrap(value: unknown): unknown {
  return [value, 'wrapped'];
}

function describeValue(value: unknown): unknown {
  return {
    described: value,
  };
}

function describeKind(value: unknown): string {
  if (isResult(value) || isOptional(value)) {
    return value.kind;
  }

  return typeof value;
}

function chainOne(value: unknown): UnknownResult {
  return typeof value === 'number'
    ? ok(wrap(value))
    : err(wrap(value));
}

function chainTwo(value: unknown): UnknownResult {
  return Array.isArray(value)
    ? err(describeValue(value))
    : ok(describeValue(value));
}

function catchThrown(action: () => unknown): unknown {
  try {
    action();
  } catch (thrown) {
    return thrown;
  }

  return undefined;
}

function waitForMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

class CodedError extends Error {
  readonly code = 'NOT_FOUND';

  toJSON(): { code: string } {
    return { code: this.code };
  }
}

describe('variants', () => {
  it('creates frozen instances', () => {
    expect(Object.isFrozen(ok(1))).toBe(true);
    expect(Object.isFrozen(err('failed'))).toBe(true);
    expect(Object.isFrozen(defect(cause))).toBe(true);
  });

  it('creates an Ok of undefined without a value', () => {
    expect(ok()).toEqual(ok(undefined));
    expect(Object.isFrozen(ok())).toBe(true);
  });

  it('creates instances of the variant classes', () => {
    expect(ok(1)).toBeInstanceOf(Ok);
    expect(err('failed')).toBeInstanceOf(Err);
    expect(defect(cause)).toBeInstanceOf(Defect);
  });

  it('exposes the kind and the payload', () => {
    expect(ok(1)).toMatchObject({
      kind: 'ok',
      value: 1,
    });
    expect(err('failed')).toMatchObject({
      kind: 'err',
      error: 'failed',
    });
    expect(defect(cause)).toMatchObject({
      kind: 'defect',
      cause,
    });
  });

  it('narrows with isOk, isErr and isDefect', () => {
    expect(ok(1).isOk()).toBe(true);
    expect(ok(1).isErr()).toBe(false);
    expect(ok(1).isDefect()).toBe(false);
    expect(err('failed').isOk()).toBe(false);
    expect(err('failed').isErr()).toBe(true);
    expect(err('failed').isDefect()).toBe(false);
    expect(defect(cause).isOk()).toBe(false);
    expect(defect(cause).isErr()).toBe(false);
    expect(defect(cause).isDefect()).toBe(true);
  });
});

describe('isResult', () => {
  it('accepts every variant', () => {
    expect(isResult(ok(1))).toBe(true);
    expect(isResult(err('failed'))).toBe(true);
    expect(isResult(defect(cause))).toBe(true);
  });

  it('accepts the plain copy of an awaited Result', async () => {
    expect(isResult(await Promise.resolve(ok(1)))).toBe(true);
  });

  it('rejects other values', () => {
    expect(isResult(null)).toBe(false);
    expect(isResult(undefined)).toBe(false);
    expect(isResult(1)).toBe(false);
    expect(isResult({
      kind: 'ok',
      value: 1,
    })).toBe(false);
    expect(isResult(Promise.resolve(ok(1)))).toBe(false);
  });
});

describe('awaiting a settled Result', () => {
  it('resolves to a frozen plain copy that equals the original', async () => {
    for (const original of [
      ok(1),
      err('failed'),
      defect(cause),
    ]) {
      const copy = await Promise.resolve(original);

      expect(copy).not.toBe(original);
      expect(copy).toEqual(original);
      expect(Object.isFrozen(copy)).toBe(true);
      expect(Object.getPrototypeOf(copy)).toBe(Object.getPrototypeOf(original));
      expect(Reflect.get(copy, 'then')).toBeUndefined();
    }
  });

  it('keeps then hidden on the original', () => {
    expect(Object.keys(ok(1))).not.toContain('then');
    expect(typeof Reflect.get(ok(1), 'then')).toBe('function');
  });
});

describe('toAsync', () => {
  it('returns a PendingResult', () => {
    expect(ok(1).toAsync()).toBeInstanceOf(PendingResult);
    expect(err('failed').toAsync()).toBeInstanceOf(PendingResult);
    expect(defect(cause).toAsync()).toBeInstanceOf(PendingResult);
  });

  it('resolves to the same outcome', async () => {
    expect(await ok(1).toAsync()).toEqual(ok(1));
    expect(await err('failed').toAsync()).toEqual(err('failed'));
    expect(await defect(cause).toAsync()).toEqual(defect(cause));
  });
});

describe('chain methods', () => {
  for (const spec of CHAIN_SPECS) {
    describe(`${spec.name} chain`, () => {
      it('runs the sync callback and keeps the result sync', () => {
        const callback = vi.fn<() => unknown>(spec.produce);
        const result = spec.invoke(spec.active, callback);

        expect(result).not.toBeInstanceOf(PendingResult);
        expect(result).toEqual(spec.expected);
        expect(callback).toHaveBeenCalledOnce();
      });

      it('lifts to an AsyncResult for an async callback', async () => {
        const callback = vi.fn<() => Promise<unknown>>(() => Promise.resolve(spec.produce()));
        const result = spec.invoke(spec.active, callback);

        expect(result).toBeInstanceOf(PendingResult);
        expect(await result).toEqual(spec.expected);
        expect(callback).toHaveBeenCalledOnce();
      });

      it('returns a Defect with the original cause when the callback throws', () => {
        const thrown = new Error('thrown');
        const result = spec.invoke(spec.active, () => {
          throw thrown;
        });

        expect(result).toEqual(defect(thrown));
      });

      it('returns a Defect with the original cause when the callback rejects', async () => {
        const rejection = new Error('rejected');
        const result = spec.invoke(spec.active, () => Promise.reject(rejection));

        expect(result).toBeInstanceOf(PendingResult);
        expect(await result).toEqual(defect(rejection));
      });

      for (const skipped of spec.skipped) {
        it(`skips the callback and returns the same ${skipped.kind}`, async () => {
          const callback = vi.fn<() => unknown>(spec.produce);
          const asyncCallback = vi.fn<() => Promise<unknown>>(() => Promise.resolve(spec.produce()));

          expect(spec.invoke(skipped, callback)).toBe(skipped);
          expect(await spec.invoke(skipped, asyncCallback)).toEqual(skipped);
          expect(callback).not.toHaveBeenCalled();
          expect(asyncCallback).not.toHaveBeenCalled();
        });

        it(`returns a pending ${skipped.kind} when the skipped callback is an async function`, async () => {
          const result = spec.invoke(skipped, async () => Promise.resolve(spec.produce()));

          expect(result).toBeInstanceOf(PendingResult);
          expect(await result).toEqual(skipped);
        });
      }
    });
  }

  for (const spec of ERROR_SIDE_SPECS) {
    it(`${spec.name} passes a Defect through untouched`, () => {
      const receiver = defect(cause);
      const callback = vi.fn<() => unknown>(spec.produce);

      expect(spec.invoke(receiver, callback)).toBe(receiver);
      expect(callback).not.toHaveBeenCalled();
    });
  }

  for (const spec of EFFECT_SPECS) {
    it(`${spec.name} awaits an async effect before continuing`, async () => {
      const order: string[] = [];
      const gate = createGate();
      const pending = spec.invoke(spec.active, async () => {
        await gate.promise;
        order.push('effect');
      });
      const tracked = Promise.resolve(pending).then((result) => {
        order.push('settled');

        return result;
      });

      order.push('sync');
      gate.open();

      expect(await tracked).toEqual(spec.expected);
      expect(order).toEqual([
        'sync',
        'effect',
        'settled',
      ]);
    });
  }

  it('keeps a Result returned by map as the value', async () => {
    expect(ok(1).map(() => ok(2))).toEqual(ok(ok(2)));
    expect(await ok(1).map(() => Promise.resolve(ok(2)))).toEqual(ok(ok(2)));
  });

  it('passes the value of an Ok to map and the error of an Err to mapErr', () => {
    expect(ok(2).map((value) => value * 2)).toEqual(ok(4));
    expect(err(2).mapErr((error) => error * 2)).toEqual(err(4));
  });

  it('passes the cause of a Defect to the defect callbacks', () => {
    const effect = vi.fn<(thrown: unknown) => void>();

    defect(cause).tapDefect(effect);

    expect(effect).toHaveBeenCalledExactlyOnceWith(cause);
    expect(defect(cause).recoverDefect((thrown) => thrown)).toEqual(ok(cause));
    expect(defect(cause).catchDefect((thrown) => thrown)).toEqual(err(cause));
  });

  it('returns a Defect of the new cause when tapDefect throws', () => {
    const thrown = new Error('thrown');
    const result = defect(cause).tapDefect(() => {
      throw thrown;
    });

    expect(result).toEqual(defect(thrown));
  });

  it('keeps the original Result when tap and tapErr effects succeed', () => {
    expect(ok(1).tap(() => 'effect')).toEqual(ok(1));
    expect(err('failed').tapErr(() => 'effect')).toEqual(err('failed'));
  });
});

describe('a callback that returns a Result', () => {
  it('map keeps the Err or Defect the callback returned as the value', () => {
    expect(ok(1).map(() => err('failed'))).toEqual(ok(err('failed')));
    expect(ok(1).map(() => defect(cause))).toEqual(ok(defect(cause)));
  });

  it('map waits for an AsyncResult and a promise of a Result, and keeps the Result as the value', async () => {
    expect(await ok(1).map(() => err('failed').toAsync())).toEqual(ok(err('failed')));
    expect(await ok(1).map(() => Promise.resolve(err('failed')))).toEqual(ok(err('failed')));
  });

  it('map keeps an Optional as the value', () => {
    const result = ok(1).map(() => some(2));

    expect(result.isOk()).toBe(true);
    expect(result.unwrap()).toEqual(some(2));
  });

  it('map on an AsyncResult keeps the Result as the value as well', async () => {
    expect(await ok(1).toAsync().map(() => err('failed'))).toEqual(ok(err('failed')));
  });

  it('map in a generic helper keeps a nested Result', () => {
    const nested = ok(ok(1)).map((value) => value);

    expect(nested.unwrap().isOk()).toBe(true);
  });

  it('recover keeps the Result the handler returned as the value', async () => {
    expect(err('missing').recover(() => ok(2))).toEqual(ok(ok(2)));
    expect(err('missing').recover(() => err('still missing'))).toEqual(ok(err('still missing')));
    expect(await err('missing').recover(() => ok(2).toAsync())).toEqual(ok(ok(2)));
  });

  it('recoverIf keeps the Result the handler returned as the value', () => {
    const handled = err('missing').recoverIf((error) => error === 'missing', () => err('still missing'));
    const guarded = err<'missing' | 'other'>('missing').recoverIf((error): error is 'missing' => error === 'missing', () => ok(2));

    expect(handled).toEqual(ok(err('still missing')));
    expect(guarded).toEqual(ok(ok(2)));
  });

  it('recoverDefect keeps the Result the handler returned as the value', () => {
    expect(defect(cause).recoverDefect(() => ok(2))).toEqual(ok(ok(2)));
    expect(defect(cause).recoverDefect(() => err('crashed'))).toEqual(ok(err('crashed')));
  });
});

describe('tap with an effect that returns a Result', () => {
  it('ignores what the effect returned at runtime, for a caller without types', async () => {
    const returnPendingErr = vi.fn<() => unknown>(() => err('not saved').toAsync());
    const returnPromisedErr = vi.fn<() => unknown>(async () => Promise.resolve(err('not saved')));

    expect(ok(1).tap(() => ok('saved'))).toEqual(ok(1));
    expect(ok(1).tap(() => err('not saved'))).toEqual(ok(1));
    expect(ok(1).tap(() => defect(cause))).toEqual(ok(1));
    expect(ok(1).tap(() => none)).toEqual(ok(1));
    expect(await ok(1).tap(returnPendingErr).toAsync()).toEqual(ok(1));
    expect(await ok(1).tap(returnPromisedErr).toAsync()).toEqual(ok(1));
  });

  it('keeps a nested Result in a generic helper', () => {
    expect(ok(err('x')).tap((value) => value)).toEqual(ok(err('x')));
  });
});

describe('flatten', () => {
  it('continues with the Result an Ok holds and stays sync', () => {
    const flattened = ok(ok(1)).flatten();

    expect(flattened).not.toBeInstanceOf(PendingResult);
    expect(flattened).toEqual(ok(1));
    expect(ok(err('failed')).flatten()).toEqual(err('failed'));
    expect(ok(defect(cause)).flatten()).toEqual(defect(cause));
  });

  it('converts an Optional', () => {
    expect(ok(some(1)).flatten()).toEqual(ok(1));
    expectNoneError(ok(none).flatten());
  });

  it('waits for an AsyncResult and a promise of a Result', async () => {
    const pending = ok(err('failed').toAsync()).flatten();

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(err('failed'));
    expect(await ok(Promise.resolve(ok(1))).flatten()).toEqual(ok(1));
  });

  it('gives a Defect when the promise rejects or the value is not a Result', async () => {
    expect(await ok(Promise.reject(cause)).flatten()).toEqual(defect(cause));
    expect(Reflect.apply(Reflect.get(ok(1), 'flatten'), ok(1), [])).toEqual(defect(expect.any(TypeError)));
  });

  it('returns an Err and a Defect as they are', () => {
    for (const receiver of SKIPPED_NOT_AN_OK) {
      expect(receiver.map(() => ok(1)).flatten()).toBe(receiver);
    }
  });

  it('runs on an AsyncResult', async () => {
    expect(await ok(ok(1)).toAsync().flatten()).toEqual(ok(1));
    expect(await ok(err('failed')).toAsync().flatten()).toEqual(err('failed'));
  });
});

describe('flatTap', () => {
  it('keeps the value when the step returns an Ok', () => {
    const step = vi.fn<(value: number) => UnknownResult>(() => ok('saved'));

    expect(ok(1).flatTap(step)).toEqual(ok(1));
    expect(step).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('gives the Err or Defect the step returned', () => {
    expect(ok(1).flatTap(() => err('not saved'))).toEqual(err('not saved'));
    expect(ok(1).flatTap(() => defect(cause))).toEqual(defect(cause));
  });

  it('converts an Optional', () => {
    expect(ok(1).flatTap(() => some('found'))).toEqual(ok(1));
    expectNoneError(ok(1).flatTap(() => none));
  });

  it('waits for an AsyncResult and a promise of a Result', async () => {
    const pending = ok(1).flatTap(() => err('not saved').toAsync());

    expect(pending).toBeInstanceOf(PendingResult);
    expect(await pending).toEqual(err('not saved'));
    expect(await ok(1).flatTap(async () => Promise.resolve(ok('saved')))).toEqual(ok(1));
  });

  it('gives a Defect when the step throws, rejects or returns something else than a Result', async () => {
    expect(ok(1).flatTap(() => {
      throw cause;
    })).toEqual(defect(cause));
    expect(await ok(1).flatTap(async () => Promise.reject(cause))).toEqual(defect(cause));
    expect(ok(1).flatTap(returnNotAResult)).toEqual(defect(expect.any(TypeError)));
  });

  it('skips the step for an Err and a Defect', () => {
    const step = vi.fn<() => UnknownResult>(() => ok(1));

    for (const receiver of SKIPPED_NOT_AN_OK) {
      expect(receiver.flatTap(step)).toBe(receiver);
    }

    expect(step).not.toHaveBeenCalled();
  });

  it('runs on an AsyncResult', async () => {
    expect(await ok(1).toAsync().flatTap(() => err('not saved'))).toEqual(err('not saved'));
    expect(await ok(1).toAsync().flatTap(() => ok('saved'))).toEqual(ok(1));
  });
});

describe('flatMap and orElse with a non-Result', () => {
  it('flatMap returns a Defect with a TypeError', async () => {
    const synced = ok(1).flatMap(returnNotAResult);
    const asynced = await ok(1).flatMap(resolveNotAResult);

    for (const result of [synced, asynced]) {
      expect(result.isDefect()).toBe(true);
      expect(Reflect.get(result, 'cause')).toBeInstanceOf(TypeError);
    }
  });

  it('orElse returns a Defect with a TypeError', async () => {
    const synced = err('failed').orElse(returnNotAResult);
    const asynced = await err('failed').orElse(resolveNotAResult);

    for (const result of [synced, asynced]) {
      expect(result.isDefect()).toBe(true);
      expect(Reflect.get(result, 'cause')).toBeInstanceOf(TypeError);
    }
  });

  it('flatMap and orElse accept an AsyncResult', async () => {
    expect(await ok(1).flatMap(() => ok(2).toAsync())).toEqual(ok(2));
    expect(await err('failed').orElse(() => ok(2).toAsync())).toEqual(ok(2));
  });

  it('flatMap and orElse return the Result of the callback', () => {
    expect(ok(1).flatMap(() => err('inner'))).toEqual(err('inner'));
    expect(err('failed').orElse(() => err('inner'))).toEqual(err('inner'));
  });
});

describe('flatMap with an error mapper', () => {
  it('replaces the error of an Err that the callback returns', () => {
    expect(ok(1).flatMap(() => err('inner'), (error) => `mapped ${error}`)).toEqual(err('mapped inner'));
  });

  it('keeps an Ok that the callback returns, without calling the mapper', () => {
    const mapError = vi.fn<() => string>(() => 'mapped');

    expect(ok(1).flatMap((value) => ok(value + 1), mapError)).toEqual(ok(2));
    expect(mapError).not.toHaveBeenCalled();
  });

  it('keeps an Err from before the step, without calling either callback', () => {
    const transform = vi.fn<() => UnknownResult>(() => ok(2));
    const mapError = vi.fn<() => string>(() => 'mapped');

    expect(err('earlier').flatMap(transform, mapError)).toEqual(err('earlier'));
    expect(transform).not.toHaveBeenCalled();
    expect(mapError).not.toHaveBeenCalled();
  });

  it('keeps a Defect, from before the step or from the callback', () => {
    const thrown = new Error('boom');
    const mapError = vi.fn<() => string>(() => 'mapped');

    expect(defect(thrown).flatMap(() => ok(2), mapError)).toEqual(defect(thrown));
    expect(ok(1).flatMap(() => {
      throw thrown;
    }, mapError)).toEqual(defect(thrown));
    expect(mapError).not.toHaveBeenCalled();
  });

  it('maps the NoneError of a None that the callback returns', () => {
    const mapped = ok(1).flatMap(() => none, (error) => error instanceof NoneError);

    expect(mapped).toEqual(err(true));
  });

  it('maps the error once an async callback settles', async () => {
    expect(await ok(1).flatMap(() => Promise.resolve(err('inner')), () => 'mapped')).toEqual(err('mapped'));
  });

  it('makes the chain async when the mapper returns a promise', async () => {
    const mapped = ok(1).flatMap(() => err('inner'), () => Promise.resolve('mapped'));

    expect(mapped).toBeInstanceOf(PendingResult);
    expect(await mapped).toEqual(err('mapped'));
  });

  it('gives a pending value when it skips an async mapper', async () => {
    const skipped = err('earlier').flatMap(() => ok(2), async () => {
      await Promise.resolve();

      return 'mapped';
    });

    expect(skipped).toBeInstanceOf(PendingResult);
    expect(await skipped).toEqual(err('earlier'));
  });

  it('gives a Defect when the mapper throws', () => {
    const thrown = new Error('boom');

    expect(ok(1).flatMap(() => err('inner'), () => {
      throw thrown;
    })).toEqual(defect(thrown));
  });
});

describe('reject', () => {
  it('keeps an Ok whose value does not satisfy the predicate', async () => {
    const onReject = vi.fn<() => string>(() => 'rejected');

    expect(ok(1).reject(() => false, onReject)).toEqual(ok(1));
    expect(await ok(1).reject(() => Promise.resolve(false), onReject)).toEqual(ok(1));
    expect(onReject).not.toHaveBeenCalled();
  });

  it('turns an Ok that satisfies the predicate into an Err', async () => {
    const onReject = vi.fn<(value: number) => unknown[]>((value) => [
      'rejected',
      value,
    ]);

    expect(ok(1).reject(() => true, onReject)).toEqual(err([
      'rejected',
      1,
    ]));
    expect(await ok(1).reject(() => Promise.resolve(true), onReject)).toEqual(err([
      'rejected',
      1,
    ]));
    expect(onReject).toHaveBeenCalledTimes(2);
  });

  it('returns a Defect when the predicate or onReject throws', async () => {
    const thrown = new Error('thrown');
    function throwThrown(): never {
      throw thrown;
    }

    expect(ok(1).reject(throwThrown, () => 'rejected')).toEqual(defect(thrown));
    expect(ok(1).reject(() => true, throwThrown)).toEqual(defect(thrown));
    expect(await ok(1).reject(() => Promise.resolve(true), throwThrown)).toEqual(defect(thrown));
  });

  it('skips the predicate on an Err and a Defect', () => {
    const predicate = vi.fn<() => boolean>(() => true);
    const thrown = new Error('thrown');

    expect(err('failed').reject(predicate, () => 'rejected')).toEqual(err('failed'));
    expect(defect(thrown).reject(predicate, () => 'rejected')).toEqual(defect(thrown));
    expect(predicate).not.toHaveBeenCalled();
  });

  it('awaits an async onReject', async () => {
    const thrown = new Error('thrown');

    expect(await ok(1).reject(() => true, async () => Promise.resolve('rejected'))).toEqual(err('rejected'));
    expect(await ok(1).reject(() => Promise.resolve(true), async () => Promise.resolve('rejected'))).toEqual(err('rejected'));
    expect(await ok(1).reject(() => true, async () => Promise.reject(thrown))).toEqual(defect(thrown));
  });

  it('removes the type of a type guard', () => {
    const result = ok<number | null>(1).reject((value): value is null => value === null, () => 'missing');

    expect(result).toEqual(ok(1));
  });
});

describe('filter', () => {
  it('keeps an Ok whose value satisfies the predicate', async () => {
    const onReject = vi.fn<() => string>(() => 'rejected');

    expect(ok(1).filter(() => true, onReject)).toEqual(ok(1));
    expect(await ok(1).filter(() => Promise.resolve(true), onReject)).toEqual(ok(1));
    expect(onReject).not.toHaveBeenCalled();
  });

  it('turns an Ok that does not satisfy the predicate into an Err', async () => {
    const onReject = vi.fn<(value: number) => unknown[]>((value) => ['rejected', value]);

    expect(ok(1).filter(() => false, onReject)).toEqual(err(['rejected', 1]));
    expect(await ok(1).filter(() => Promise.resolve(false), onReject)).toEqual(err(['rejected', 1]));
    expect(onReject).toHaveBeenCalledTimes(2);
  });

  it('returns a Defect when onReject throws', async () => {
    const thrown = new Error('thrown');
    function onReject(): never {
      throw thrown;
    }

    expect(ok(1).filter(() => false, onReject)).toEqual(defect(thrown));
    expect(await ok(1).filter(() => Promise.resolve(false), onReject)).toEqual(defect(thrown));
  });

  it('awaits an async onReject', async () => {
    const thrown = new Error('thrown');

    expect(await ok(1).filter(() => false, async () => Promise.resolve('rejected'))).toEqual(err('rejected'));
    expect(await ok(1).filter(() => Promise.resolve(false), async () => Promise.resolve('rejected'))).toEqual(err('rejected'));
    expect(await ok(1).filter(() => false, async () => Promise.reject(thrown))).toEqual(defect(thrown));
  });

  it('stays sync with an async onReject when the value is kept', () => {
    expect(ok(1).filter(() => true, async () => Promise.resolve('rejected'))).toEqual(ok(1));
  });

  it('narrows with a type guard', () => {
    const result = ok<number | string>(1).filter((value): value is number => typeof value === 'number', () => 'rejected');

    expect(result).toEqual(ok(1));
  });
});

describe('recoverIf', () => {
  it('returns the same Err when the predicate does not match', () => {
    const handler = vi.fn<(error: string) => number>(() => 7);

    expect(err('failed').recoverIf(() => false, handler)).toEqual(err('failed'));
    expect(handler).not.toHaveBeenCalled();
  });

  it('passes the error to the predicate and the handler', () => {
    const predicate = vi.fn<(error: string) => boolean>(() => true);
    const handler = vi.fn<(error: string) => number>(() => 7);

    err('failed').recoverIf(predicate, handler);

    expect(predicate).toHaveBeenCalledExactlyOnceWith('failed');
    expect(handler).toHaveBeenCalledExactlyOnceWith('failed');
  });

  it('returns a Defect when the predicate throws', () => {
    const thrown = new Error('thrown');
    const handler = vi.fn<(error: string) => number>(() => 7);
    const result = err('failed').recoverIf(() => {
      throw thrown;
    }, handler);

    expect(result).toEqual(defect(thrown));
    expect(handler).not.toHaveBeenCalled();
  });

  it('narrows with a type guard', () => {
    const result = err<string | number>('failed').recoverIf((error): error is string => typeof error === 'string', () => 7);

    expect(result).toEqual(ok(7));
  });

  it('recovers through an async predicate that matches', async () => {
    const result = err('failed').recoverIf(() => Promise.resolve(true), () => 7);

    expect(await result).toEqual(ok(7));
  });

  it('keeps the Err through an async predicate that does not match', async () => {
    const result = err('failed').recoverIf(() => Promise.resolve(false), () => 7);

    expect(await result).toEqual(err('failed'));
  });
});

describe('terminal methods', () => {
  it('unwrap returns the value of an Ok', () => {
    expect(ok(1).unwrap()).toBe(1);
  });

  it('unwrap throws an UnwrapError with the error as cause for an Err', () => {
    const thrown = catchThrown(() => err('failed').unwrap());

    expect(thrown).toBeInstanceOf(UnwrapError);
    expect(thrown).toHaveProperty('cause', 'failed');
  });

  it('unwrap describes the error in its message', () => {
    expect(() => err({ status: 404 }).unwrap()).toThrow('Called unwrap on an Err: {"status":404}');
  });

  it('unwrap throws an UnwrapError with the given message for an Err', () => {
    const thrown = catchThrown(() => err('failed').unwrap('User not found'));

    expect(thrown).toBeInstanceOf(UnwrapError);
    expect(thrown).toHaveProperty('message', 'User not found');
    expect(thrown).toHaveProperty('cause', 'failed');
  });

  it('unwrap ignores the message for a Defect', () => {
    expect(catchThrown(() => defect(cause).unwrap('User not found'))).toBe(cause);
  });

  it('unwrap rethrows the original cause for a Defect', () => {
    expect(catchThrown(() => defect(cause).unwrap())).toBe(cause);
  });

  it('unwrapErr returns the error of an Err', () => {
    expect(err('failed').unwrapErr()).toBe('failed');
  });

  it('unwrapErr throws an UnwrapError with the value as cause for an Ok', () => {
    const thrown = catchThrown(() => ok(1).unwrapErr());

    expect(thrown).toBeInstanceOf(UnwrapError);
    expect(thrown).toHaveProperty('cause', 1);
  });

  it('unwrapErr describes the value in its message', () => {
    expect(() => ok('done').unwrapErr()).toThrow('Called unwrapErr on an Ok: "done"');
  });

  it('unwrapErr rethrows the original cause for a Defect', () => {
    expect(catchThrown(() => defect(cause).unwrapErr())).toBe(cause);
  });

  it('merge returns the value or the error and rethrows the cause of a Defect', () => {
    expect(ok(1).merge()).toBe(1);
    expect(err('failed').merge()).toBe('failed');
    expect(catchThrown(() => defect(cause).merge())).toBe(cause);
  });

  it('unwrapOr returns the value of an Ok and the fallback otherwise', () => {
    expect(ok(1).unwrapOr(0)).toBe(1);
    expect(err('failed').unwrapOr(0)).toBe(0);
    expect(defect(cause).unwrapOr(0)).toBe(0);
  });

  it('unwrapOrElse computes the fallback only for an Err or a Defect', () => {
    const computeFallback = vi.fn<() => number>(() => 0);

    expect(ok(1).unwrapOrElse(computeFallback)).toBe(1);
    expect(computeFallback).not.toHaveBeenCalled();
    expect(err('failed').unwrapOrElse(computeFallback)).toBe(0);
    expect(defect(cause).unwrapOrElse(computeFallback)).toBe(0);
    expect(computeFallback).toHaveBeenCalledTimes(2);
  });

  it('unwrapOrElse does not catch a throwing callback', () => {
    const thrown = new Error('thrown');

    expect(catchThrown(() => err('failed').unwrapOrElse(() => {
      throw thrown;
    }))).toBe(thrown);
  });

  it('match calls only the handler of the variant', () => {
    const handlers = {
      ok: vi.fn<(value: number) => string>((value) => `ok ${value}`),
      err: vi.fn<(error: string) => string>((error) => `err ${error}`),
      defect: vi.fn<() => string>(() => 'defect'),
    };

    expect(ok(1).match(handlers)).toBe('ok 1');
    expect(handlers.err).not.toHaveBeenCalled();
    expect(handlers.defect).not.toHaveBeenCalled();
    expect(err('failed').match(handlers)).toBe('err failed');
    expect(defect(cause).match(handlers)).toBe('defect');
    expect(handlers.defect).toHaveBeenCalledExactlyOnceWith(cause);
    expect(handlers.ok).toHaveBeenCalledOnce();
  });

  it('match does not catch a throwing handler', () => {
    const thrown = new Error('thrown');
    const handlers = {
      ok: (): never => {
        throw thrown;
      },
      err: (): string => 'err',
      defect: (): string => 'defect',
    };

    expect(catchThrown(() => ok(1).match(handlers))).toBe(thrown);
  });

  it('isOkAnd checks the predicate only for an Ok', () => {
    const predicate = vi.fn<(value: number) => boolean>((value) => value > 0);

    expect(ok(1).isOkAnd(predicate)).toBe(true);
    expect(ok(-1).isOkAnd(predicate)).toBe(false);
    expect(err('failed').isOkAnd(predicate)).toBe(false);
    expect(defect(cause).isOkAnd(predicate)).toBe(false);
    expect(predicate).toHaveBeenCalledTimes(2);
  });

  it('isErrAnd checks the predicate only for an Err', () => {
    const predicate = vi.fn<(error: string) => boolean>((error) => error === 'failed');

    expect(err('failed').isErrAnd(predicate)).toBe(true);
    expect(err('other').isErrAnd(predicate)).toBe(false);
    expect(ok(1).isErrAnd(predicate)).toBe(false);
    expect(defect(cause).isErrAnd(predicate)).toBe(false);
    expect(predicate).toHaveBeenCalledTimes(2);
  });

  it('isOkAnd does not catch a throwing predicate', () => {
    const thrown = new Error('thrown');

    expect(catchThrown(() => ok(1).isOkAnd(() => {
      throw thrown;
    }))).toBe(thrown);
  });
});

describe('attempt', () => {
  it('settles a sync value', () => {
    const settle = vi.fn<(produced: unknown) => UnknownResult>((produced) => ok(produced));
    const result = attempt(() => 1, settle);

    expect(result).toEqual(ok(1));
    expect(settle).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('settles a settled Result without treating it as pending', () => {
    const produced = ok(1);
    const settle = vi.fn<() => UnknownResult>(() => err('settled'));

    expect(attempt(() => produced, settle)).toEqual(err('settled'));
    expect(settle).toHaveBeenCalledExactlyOnceWith(produced);
  });

  it('settles a pending value into an AsyncResult', async () => {
    const result = attempt(() => Promise.resolve(1), ok);

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok(1));
  });

  it('returns a Defect when the run throws', () => {
    const result = attempt(() => {
      throw cause;
    }, ok);

    expect(result).toEqual(defect(cause));
  });

  it('returns a Defect when the run rejects', async () => {
    const result = attempt(() => Promise.reject(cause), ok);

    expect(await result).toEqual(defect(cause));
  });

  it('returns a Defect when settle throws for a sync value', () => {
    const result = attempt(() => 1, () => {
      throw cause;
    });

    expect(result).toEqual(defect(cause));
  });

  it('returns a Defect when settle throws after an async value', async () => {
    const result = attempt(() => Promise.resolve(1), () => {
      throw cause;
    });

    expect(await result).toEqual(defect(cause));
  });

  it('does not trigger an unhandled rejection for an un-awaited rejecting callback', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const pending = ok(1).map(() => Promise.reject(new Error('rejected')));

    for (let turn = 0; turn < 3; turn += 1) {
      await waitForMacrotask();
    }

    process.off('unhandledRejection', onUnhandledRejection);

    expect(pending).toBeInstanceOf(PendingResult);
    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });
});

describe('laws', () => {
  const samples = getSamples(buildValueArbitrary(), {
    count: DEFAULT_SAMPLE_COUNT,
    seed: DEFAULT_SEED,
  });
  const receivers: UnknownResult[] = samples.flatMap((sample) => [
    ok(sample),
    err(sample),
    defect(sample),
  ]);
  const nestedReceivers: SyncResult<ResultLike>[] = samples.flatMap((sample) => [
    ok(ok(sample)),
    ok(err(sample)),
    ok(defect(sample)),
    ok(some(sample)),
    ok(none),
  ]);

  it('satisfies functor identity for map', () => {
    for (const receiver of receivers) {
      expect(receiver.map((value) => value)).toEqual(receiver);
    }
  });

  it('satisfies functor composition for map', () => {
    for (const receiver of receivers) {
      expect(receiver.map(wrap).map(describeValue)).toEqual(receiver.map((value) => describeValue(wrap(value))));
    }
  });

  it('satisfies monad left identity for flatMap', () => {
    for (const sample of samples) {
      expect(ok(sample).flatMap(chainOne)).toEqual(chainOne(sample));
      expect(ok(sample).flatMap(chainTwo)).toEqual(chainTwo(sample));
    }
  });

  it('satisfies monad right identity for flatMap', () => {
    for (const receiver of receivers) {
      expect(receiver.flatMap((value) => ok(value))).toEqual(receiver);
    }
  });

  it('satisfies monad associativity for flatMap', () => {
    for (const receiver of receivers) {
      const chained = receiver.flatMap(chainOne).flatMap(chainTwo);
      const nested = receiver.flatMap((value) => chainOne(value).flatMap(chainTwo));

      expect(chained).toEqual(nested);
    }
  });

  it('satisfies functor identity for map on a Result that holds a Result or an Optional', () => {
    for (const receiver of nestedReceivers) {
      expect(receiver.map((value) => value)).toEqual(receiver);
    }
  });

  it('satisfies functor composition for map with any callback', () => {
    for (const receiver of receivers) {
      for (const transform of TRANSFORMS) {
        expect(receiver.map(transform).map(describeKind)).toEqual(receiver.map((value) => describeKind(transform(value))));
      }
    }
  });

  it('agrees map with flatMap and ok for any callback', () => {
    for (const receiver of receivers) {
      for (const transform of TRANSFORMS) {
        expect(receiver.map(transform)).toEqual(receiver.flatMap((value) => ok(transform(value))));
      }
    }
  });

  it('satisfies bifunctor identity and composition for mapErr', () => {
    for (const receiver of [
      ...receivers,
      ...nestedReceivers,
    ]) {
      expect(receiver.mapErr((error) => error)).toEqual(receiver);

      for (const transform of TRANSFORMS) {
        expect(receiver.mapErr(transform).mapErr(describeKind)).toEqual(receiver.mapErr((error) => describeKind(transform(error))));
      }
    }
  });

  it('commutes map and mapErr', () => {
    for (const receiver of receivers) {
      expect(receiver.map(wrap).mapErr(describeValue)).toEqual(receiver.mapErr(describeValue).map(wrap));
    }
  });

  it('has err as left zero for flatMap', () => {
    for (const sample of samples) {
      expect(err(sample).flatMap(chainOne)).toEqual(err(sample));
    }
  });

  it('satisfies the catch laws for orElse', () => {
    for (const sample of samples) {
      expect(err(sample).orElse(chainOne)).toEqual(chainOne(sample));
    }

    for (const receiver of receivers) {
      const chained = receiver.orElse(chainOne).orElse(chainTwo);
      const nested = receiver.orElse((error) => chainOne(error).orElse(chainTwo));

      expect(receiver.orElse((error) => err(error))).toEqual(receiver);
      expect(chained).toEqual(nested);
    }
  });

  it('agrees recover with orElse and ok for any callback', () => {
    for (const receiver of receivers) {
      for (const transform of TRANSFORMS) {
        expect(receiver.recover(transform)).toEqual(receiver.orElse((error) => ok(transform(error))));
      }
    }
  });

  it('keeps the Result for tap with any effect', () => {
    for (const receiver of receivers) {
      for (const transform of TRANSFORMS) {
        expect(receiver.tap(transform)).toEqual(receiver);
      }
    }
  });

  it('agrees flatTap with flatMap that keeps the value', () => {
    for (const receiver of receivers) {
      for (const step of [
        chainOne,
        chainTwo,
      ]) {
        expect(receiver.flatTap(step)).toEqual(receiver.flatMap((value) => step(value).map(() => value)));
      }
    }
  });

  it('agrees flatten with flatMap of the identity', () => {
    for (const receiver of nestedReceivers) {
      expect(receiver.flatten()).toEqual(receiver.flatMap((value) => value));
    }
  });

  it('agrees map and flatten with flatMap', () => {
    for (const receiver of receivers) {
      for (const step of [
        chainOne,
        chainTwo,
      ]) {
        expect(receiver.map(step).flatten()).toEqual(receiver.flatMap(step));
      }
    }
  });

  it('agrees zip with flatMap and map', () => {
    for (const receiver of receivers) {
      for (const other of OTHERS) {
        expect(receiver.zip(other)).toEqual(receiver.flatMap((value) => other.map((otherValue) => [
          value,
          otherValue,
        ])));
      }
    }
  });

  it('is associative for or', () => {
    for (const first of OTHERS) {
      for (const second of OTHERS) {
        for (const third of OTHERS) {
          expect(first.or(second).or(third)).toEqual(first.or(second.or(third)));
        }
      }
    }
  });
});

function notAResult(): UnknownResult;
function notAResult(): unknown {
  return 5;
}

interface OtherSpec {
  name: string;
  invoke(receiver: UnknownResult, other: UnknownResult | PromiseLike<UnknownResult>): unknown;
  expectOk(value: unknown, otherValue: unknown): UnknownResult;
}

const OTHER_SPECS: readonly OtherSpec[] = [
  {
    name: 'and',
    invoke: (receiver, other) => receiver.and(other),
    expectOk: (_value, otherValue) => ok(otherValue),
  },
  {
    name: 'zip',
    invoke: (receiver, other) => receiver.zip(other),
    expectOk: (value, otherValue) => ok([
      value,
      otherValue,
    ]),
  },
];

for (const spec of OTHER_SPECS) {
  describe(`${spec.name} with another Result`, () => {
    it('combines an Ok with the value of another Ok and stays sync', () => {
      const result = spec.invoke(ok(1), ok('next'));

      expect(result).not.toBeInstanceOf(PendingResult);
      expect(result).toEqual(spec.expectOk(1, 'next'));
    });

    it('combines an Ok of undefined with an Ok of undefined', () => {
      expect(spec.invoke(ok(undefined), ok(undefined))).toEqual(spec.expectOk(undefined, undefined));
    });

    it('returns the Err of the other for an Ok', () => {
      expect(spec.invoke(ok(1), err('other'))).toEqual(err('other'));
    });

    it('returns the Defect of the other for an Ok', () => {
      expect(spec.invoke(ok(1), defect(cause))).toEqual(defect(cause));
    });

    it('skips the other for an Err and a Defect', () => {
      for (const receiver of [
        err('failed'),
        defect(cause),
      ]) {
        const result = spec.invoke(receiver, ok('next'));

        expect(result).not.toBeInstanceOf(PendingResult);
        expect(result).toEqual(receiver);
        expect(spec.invoke(receiver, err('other'))).toEqual(receiver);
      }
    });

    it('lifts to an AsyncResult for a promise of a Result', async () => {
      const result = spec.invoke(ok(1), Promise.resolve(ok('next')));

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(spec.expectOk(1, 'next'));
    });

    it('lifts to an AsyncResult for an AsyncResult', async () => {
      const result = spec.invoke(ok(1), ok('next').toAsync());

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(spec.expectOk(1, 'next'));
    });

    it('returns the Err and the Defect of a pending other for an Ok', async () => {
      expect(await spec.invoke(ok(1), Promise.resolve(err('other')))).toEqual(err('other'));
      expect(await spec.invoke(ok(1), err('other').toAsync())).toEqual(err('other'));
      expect(await spec.invoke(ok(1), Promise.resolve(defect(cause)))).toEqual(defect(cause));
    });

    it('returns a pending value that keeps an Err and a Defect when the other is pending', async () => {
      for (const receiver of [
        err('failed'),
        defect(cause),
      ]) {
        const result = spec.invoke(receiver, Promise.resolve(ok('next')));

        expect(result).toBeInstanceOf(PendingResult);
        expect(await result).toEqual(receiver);
      }
    });

    it('returns a Defect with the reason when the promise rejects', async () => {
      const result = spec.invoke(ok(1), Promise.reject(cause));

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(defect(cause));
    });

    it('returns a Defect with a TypeError when the other is not a Result', () => {
      const result = spec.invoke(ok(1), notAResult());

      expect(result).toEqual(defect(expect.any(TypeError)));
    });

    it('returns a Defect with a TypeError when the promise resolves to something else than a Result', async () => {
      const result = await spec.invoke(ok(1), Promise.resolve(notAResult()));

      expect(result).toEqual(defect(expect.any(TypeError)));
    });

    it('does not inspect the other for an Err', () => {
      expect(spec.invoke(err('failed'), notAResult())).toEqual(err('failed'));
    });
  });
}

describe('or', () => {
  it('replaces an Err with the other Result and stays sync', () => {
    const result = err('failed').or(ok('fallback'));

    expect(result).not.toBeInstanceOf(PendingResult);
    expect(result).toEqual(ok('fallback'));
    expect(err('failed').or(err('other'))).toEqual(err('other'));
    expect(err('failed').or(defect(cause))).toEqual(defect(cause));
  });

  it('keeps an Ok and a Defect without inspecting the other', () => {
    for (const receiver of [
      ok(1),
      defect(cause),
    ]) {
      const result = receiver.or(notAResult());

      expect(result).not.toBeInstanceOf(PendingResult);
      expect(result).toEqual(receiver);
    }
  });

  it('converts an Optional', () => {
    expect(err('failed').or(some(2))).toEqual(ok(2));
    expectNoneError(err('failed').or(none));
  });

  it('lifts to an AsyncResult for a pending other', async () => {
    const promised = err('failed').or(Promise.resolve(ok('next')));
    const pending = err('failed').or(ok('next').toAsync());

    expect(promised).toBeInstanceOf(PendingResult);
    expect(await promised).toEqual(ok('next'));
    expect(await pending).toEqual(ok('next'));
  });

  it('returns a pending value that keeps an Ok and a Defect when the other is pending', async () => {
    for (const receiver of [
      ok(1),
      defect(cause),
    ]) {
      const result = receiver.or(Promise.resolve(ok('next')));

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(receiver);
    }
  });

  it('returns a Defect with the reason when the promise rejects', async () => {
    expect(await err('failed').or(Promise.reject(cause))).toEqual(defect(cause));
  });

  it('returns a Defect with a TypeError when the other is not a Result', () => {
    expect(err('failed').or(notAResult())).toEqual(defect(expect.any(TypeError)));
  });
});

describe('toJSON', () => {
  it('serializes an Ok', () => {
    expect(ok(1).toJSON()).toEqual({
      kind: 'ok',
      value: 1,
    });
  });

  it('serializes an Err with an error that is not an Error', () => {
    expect(err('failed').toJSON()).toEqual({
      kind: 'err',
      error: 'failed',
      errorIsError: false,
    });
  });

  it('serializes an Err with an Error as its name, message and stack', () => {
    const rangeError = new RangeError('range');

    expect(err(rangeError).toJSON()).toEqual({
      kind: 'err',
      error: {
        name: 'RangeError',
        message: 'range',
        stack: rangeError.stack,
      },
      errorIsError: true,
    });
  });

  it('serializes a Defect with a cause that is not an Error', () => {
    expect(defect('text').toJSON()).toEqual({
      kind: 'defect',
      cause: 'text',
      causeIsError: false,
    });
  });

  it('serializes a Defect with an Error cause as its name, message and stack', () => {
    const typeError = new TypeError('type');

    expect(defect(typeError).toJSON()).toEqual({
      kind: 'defect',
      cause: {
        name: 'TypeError',
        message: 'type',
        stack: typeError.stack,
      },
      causeIsError: true,
    });
  });

  it('leaves an Error with a toJSON method to that method', () => {
    const notFound = new CodedError('missing');

    expect(err(notFound).toJSON()).toEqual({
      kind: 'err',
      error: notFound,
      errorIsError: false,
    });
    expect(defect(notFound).toJSON()).toEqual({
      kind: 'defect',
      cause: notFound,
      causeIsError: false,
    });
    expect(JSON.stringify(err(notFound))).toBe('{"kind":"err","error":{"code":"NOT_FOUND"},"errorIsError":false}');
    expect(JSON.stringify(defect(notFound))).toBe('{"kind":"defect","cause":{"code":"NOT_FOUND"},"causeIsError":false}');
  });

  it('keeps the value of an Ok of undefined', () => {
    expect(ok(undefined).toJSON()).toEqual({
      kind: 'ok',
      value: undefined,
    });
  });

  it('is called by JSON.stringify', () => {
    expect(JSON.stringify(ok(1))).toBe('{"kind":"ok","value":1}');
    expect(JSON.stringify(err('failed'))).toBe('{"kind":"err","error":"failed","errorIsError":false}');
    expect(JSON.stringify(defect(null))).toBe('{"kind":"defect","cause":null,"causeIsError":false}');
    expect(JSON.stringify(ok(undefined))).toBe('{"kind":"ok"}');
  });

  it('serializes a nested Result inside another value', () => {
    expect(JSON.parse(JSON.stringify({
      result: ok(1),
    }))).toEqual({
      result: {
        kind: 'ok',
        value: 1,
      },
    });
  });
});

describe('Symbol.iterator', () => {
  it('yields the value of an Ok once', () => {
    expect([...ok(1)]).toEqual([1]);
  });

  it('yields an undefined value of an Ok', () => {
    expect([...ok(undefined)]).toEqual([undefined]);
  });

  it('yields nothing for an Err and a Defect', () => {
    expect([...err('failed')]).toEqual([]);
    expect([...defect(cause)]).toEqual([]);
  });

  it('works with for...of', () => {
    const seen: unknown[] = [];

    for (const value of ok('text')) {
      seen.push(value);
    }

    expect(seen).toEqual(['text']);
  });

  it('can be iterated again', () => {
    const result = ok(1);

    expect([...result]).toEqual([...result]);
  });
});

function expectNoneError(result: UnknownResult): void {
  expect(result.isErr()).toBe(true);
  expect(result.isErr() && result.error).toBeInstanceOf(NoneError);
}

describe('accepting an Optional', () => {
  it('expectResult turns a Some into an Ok of its value', () => {
    expect(expectResult(some(1))).toEqual(ok(1));
    expect(expectResult(some(null))).toEqual(ok(null));
  });

  it('expectResult turns a Some of undefined into an Ok of undefined', () => {
    expect(expectResult(some(undefined))).toEqual(ok(undefined));
  });

  it('expectResult turns None into an Err of a NoneError', () => {
    const result = expectResult(none);

    expect(result.isErr() && result.error).toBeInstanceOf(NoneError);
  });

  it('expectResult still turns anything else into a Defect with a TypeError', () => {
    const result = expectResult(5);

    expect(result.isDefect() && result.cause).toBeInstanceOf(TypeError);
  });

  it('flatMap and orElse convert an Optional the callback returns', () => {
    expect(ok(1).flatMap((value) => some(value + 1))).toEqual(ok(2));
    expectNoneError(ok(1).flatMap(() => none));
    expect(err('failed').orElse(() => some(3))).toEqual(ok(3));
  });

  it('flatMap converts a promise of an Optional', async () => {
    expect(await ok(1).flatMap(async () => Promise.resolve(some(3)))).toEqual(ok(3));
    expectNoneError(await ok(1).flatMap(async () => Promise.resolve(none)));
  });

  it('flatMap gives a Defect when the promise of an Optional rejects', async () => {
    expect(await ok(1).flatMap(async () => Promise.reject(cause))).toEqual(defect(cause));
  });

  it('and and zip convert an Optional', () => {
    expect(ok(1).and(some('a'))).toEqual(ok('a'));
    expect(ok(1).zip(some('a'))).toEqual(ok([
      1,
      'a',
    ]));
    expectNoneError(ok(1).zip(none));
  });
});
