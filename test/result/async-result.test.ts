import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  type AsyncResult,
  PendingResult,
} from '#lonad/result/async-result';
import {
  defect,
  err,
  ok,
  type ResultLike,
  type UnknownResult,
} from '#lonad/result/result-core';
import * as Result from '#lonad/result/result';
import {
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from '#test/support/arbitrary';

type Kind = 'ok' | 'err' | 'defect';
type Callback = (input: unknown) => unknown;

interface MethodSpec {
  label: string;
  name: string;
  activeKind: Kind;
  produce: Callback;
  buildParameters(callback: Callback): unknown[];
}

const KINDS: readonly Kind[] = [
  'ok',
  'err',
  'defect',
];
const TYPE_GUARDS: readonly string[] = [
  'isOk',
  'isErr',
  'isDefect',
];

interface TerminalSpec {
  name: string;
  parameters: unknown[];
}

type Outcome =
  | {
    kind: 'returned';
    value: unknown;
  }
  | {
    kind: 'thrown';
    cause: unknown;
  };

const TERMINAL_SPECS: readonly TerminalSpec[] = [
  {
    name: 'unwrap',
    parameters: [],
  },
  {
    name: 'unwrapErr',
    parameters: [],
  },
  {
    name: 'unwrapOr',
    parameters: ['fallback'],
  },
  {
    name: 'unwrapOrElse',
    parameters: [() => 'computed'],
  },
  {
    name: 'merge',
    parameters: [],
  },
  {
    name: 'match',
    parameters: [
      {
        ok: wrap,
        err: describeValue,
        defect: (cause: unknown) => [
          'defect',
          cause,
        ],
      },
    ],
  },
  {
    name: 'isOkAnd',
    parameters: [isNumber],
  },
  {
    name: 'isErrAnd',
    parameters: [isNumber],
  },
];
const UNHANDLED_REJECTION_TURNS = 5;

const METHOD_SPECS: readonly MethodSpec[] = [
  {
    label: 'map',
    name: 'map',
    activeKind: 'ok',
    produce: wrap,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'mapErr',
    name: 'mapErr',
    activeKind: 'err',
    produce: wrap,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'flatMap',
    name: 'flatMap',
    activeKind: 'ok',
    produce: chainOne,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'filter',
    name: 'filter',
    activeKind: 'ok',
    produce: isNumber,
    buildParameters: (callback) => [
      callback,
      (value: unknown) => [
        'rejected',
        value,
      ],
    ],
  },
  {
    label: 'reject',
    name: 'reject',
    activeKind: 'ok',
    produce: isNumber,
    buildParameters: (callback) => [
      callback,
      (value: unknown) => [
        'rejected',
        value,
      ],
    ],
  },
  {
    label: 'tap',
    name: 'tap',
    activeKind: 'ok',
    produce: describeValue,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'tapErr',
    name: 'tapErr',
    activeKind: 'err',
    produce: describeValue,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'tapDefect',
    name: 'tapDefect',
    activeKind: 'defect',
    produce: describeValue,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'recover',
    name: 'recover',
    activeKind: 'err',
    produce: wrap,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'recoverIf with a handler',
    name: 'recoverIf',
    activeKind: 'err',
    produce: wrap,
    buildParameters: (callback) => [
      () => true,
      callback,
    ],
  },
  {
    label: 'recoverIf with a predicate',
    name: 'recoverIf',
    activeKind: 'err',
    produce: isNumber,
    buildParameters: (callback) => [
      callback,
      wrap,
    ],
  },
  {
    label: 'orElse',
    name: 'orElse',
    activeKind: 'err',
    produce: chainOne,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'recoverDefect',
    name: 'recoverDefect',
    activeKind: 'defect',
    produce: wrap,
    buildParameters: (callback) => [callback],
  },
  {
    label: 'catchDefect',
    name: 'catchDefect',
    activeKind: 'defect',
    produce: wrap,
    buildParameters: (callback) => [callback],
  },
];

const samples = getSamples(buildValueArbitrary(), {
  count: DEFAULT_SAMPLE_COUNT,
  seed: DEFAULT_SEED,
});
const RECEIVERS: UnknownResult[] = samples.flatMap((sample) => KINDS.map((kind) => buildReceiver(kind, sample)));

function buildReceiver(kind: Kind, payload: unknown): UnknownResult {
  if (kind === 'ok') {
    return ok(payload);
  }

  if (kind === 'err') {
    return err(payload);
  }

  return defect(payload);
}

function pend(result: UnknownResult): AsyncResult<unknown>;
function pend(result: UnknownResult): unknown {
  return new PendingResult(Promise.resolve(result));
}

function liftAsync(callback: Callback): Callback {
  return (input) => Promise.resolve(callback(input));
}

function invokeMethod(receiver: object, name: string, parameters: unknown[]): unknown {
  const method: unknown = Reflect.get(receiver, name);

  if (typeof method !== 'function') {
    throw new TypeError(`${name} is not a function`);
  }

  return Reflect.apply(method, receiver, parameters);
}

function captureOutcome(run: () => unknown): Outcome {
  try {
    return {
      kind: 'returned',
      value: run(),
    };
  } catch (cause) {
    return {
      kind: 'thrown',
      cause,
    };
  }
}

async function captureAsyncOutcome(produced: unknown): Promise<Outcome> {
  try {
    return {
      kind: 'returned',
      value: await produced,
    };
  } catch (cause) {
    return {
      kind: 'thrown',
      cause,
    };
  }
}

function readCause(result: UnknownResult): unknown {
  return result.isDefect()
    ? result.cause
    : undefined;
}

function wrap(value: unknown): unknown {
  return [
    value,
    'wrapped',
  ];
}

function describeValue(value: unknown): unknown {
  return {
    described: value,
  };
}

function isNumber(value: unknown): boolean {
  return typeof value === 'number';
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

function chainOneAsync(value: unknown): Promise<UnknownResult> {
  return Promise.resolve(chainOne(value));
}

function chainTwoAsync(value: unknown): Promise<UnknownResult> {
  return Promise.resolve(chainTwo(value));
}

function returnNotAResult(): UnknownResult;
function returnNotAResult(): unknown {
  return 5;
}

function resolveNotAResult(): Promise<UnknownResult>;
function resolveNotAResult(): unknown {
  return Promise.resolve(5);
}

const NOT_A_RESULT_CALLBACKS: ReadonlyArray<() => ResultLike> = [
  returnNotAResult,
  resolveNotAResult,
];

function waitForMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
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

describe('PendingResult', () => {
  it('is a Promise for the type system, tagged as an AsyncResult', () => {
    const pending = new PendingResult(Promise.resolve(ok(1)));

    expect(Object.prototype.toString.call(pending)).toBe('[object AsyncResult]');
  });

  it('catch never calls its handler and resolves to the Result', async () => {
    const onRejected = vi.fn<() => string>(() => 'rejected');

    expect(await new PendingResult(Promise.resolve(err('failed'))).catch(onRejected)).toEqual(err('failed'));
    expect(onRejected).not.toHaveBeenCalled();
  });

  it('finally calls its callback and resolves to the Result', async () => {
    const onFinally = vi.fn<() => void>();

    expect(await new PendingResult(Promise.resolve(ok(1))).finally(onFinally)).toEqual(ok(1));
    expect(onFinally).toHaveBeenCalledOnce();
  });

  it('resolves to the wrapped Result', async () => {
    const pending = new PendingResult(Promise.resolve(ok(1)));

    expect(await pending).toEqual(ok(1));
  });

  it('resolves to an Err and to a Defect as they are', async () => {
    const cause = new Error('boom');

    expect(await new PendingResult(Promise.resolve(err('failed')))).toEqual(err('failed'));
    expect(await new PendingResult(Promise.resolve(defect(cause)))).toEqual(defect(cause));
  });

  it('passes the Result to onFulfilled and resolves to what it returns', async () => {
    const pending = new PendingResult(Promise.resolve(ok(2)));
    const value = await pending.then((result) => result.unwrap());

    expect(value).toBe(2);
  });

  it('resolves to the Result when no handler is given', async () => {
    const pending = new PendingResult(Promise.resolve(ok(3)));

    expect(await pending.then()).toEqual(ok(3));
  });

  it('resolves to the Result when onFulfilled is null', async () => {
    const pending = new PendingResult(Promise.resolve(ok(3)));

    expect(await pending.then(null, null)).toEqual(ok(3));
  });

  it('forwards onRejected to the wrapped promise', async () => {
    const cause = new Error('rejected');
    const pending = new PendingResult(Promise.reject(cause));
    const reason = await pending.then(undefined, (rejection) => rejection);

    expect(reason).toBe(cause);
  });

  it('does not call onRejected when the wrapped promise resolves', async () => {
    const onRejected = vi.fn<(reason: unknown) => unknown>();
    const pending = new PendingResult(Promise.resolve(ok(1)));

    expect(await pending.then(undefined, onRejected)).toEqual(ok(1));
    expect(onRejected).not.toHaveBeenCalled();
  });

  it('resolves to the same Result when awaited twice', async () => {
    const pending = new PendingResult(Promise.resolve(err('failed')));

    expect(await pending).toEqual(await pending);
  });

  it('can be awaited through Promise.resolve', async () => {
    const pending = new PendingResult(Promise.resolve(ok(4)));

    expect(await Promise.resolve(pending)).toEqual(ok(4));
  });

  it('resolves to a frozen plain copy that is not awaitable again', async () => {
    const settled = await new PendingResult(Promise.resolve(ok(1)));

    expect(Object.isFrozen(settled)).toBe(true);
    expect(Reflect.get(settled, 'then')).toBeUndefined();
  });

  it('has no type guard', () => {
    const pending = pend(ok(1));

    for (const name of TYPE_GUARDS) {
      expect(Reflect.has(pending, name)).toBe(false);
    }
  });

  it('installs the terminal methods as non-enumerable properties', () => {
    for (const spec of TERMINAL_SPECS) {
      expect(typeof Reflect.get(PendingResult.prototype, spec.name)).toBe('function');
    }
  });

  it('installs the chain methods as non-enumerable properties', () => {
    expect(Object.keys(PendingResult.prototype)).toEqual([]);

    for (const spec of METHOD_SPECS) {
      expect(typeof Reflect.get(PendingResult.prototype, spec.name)).toBe('function');
    }

    expect(typeof Reflect.get(PendingResult.prototype, 'toAsync')).toBe('function');
  });
});

for (const spec of METHOD_SPECS) {
  describe(`${spec.label} on a pending value`, () => {
    it('returns a PendingResult for every variant, with a sync and an async callback', () => {
      for (const kind of KINDS) {
        const receiver = pend(buildReceiver(kind, 1));
        const syncCallback = vi.fn<Callback>(spec.produce);
        const asyncCallback = vi.fn<Callback>((input) => Promise.resolve(spec.produce(input)));

        expect(invokeMethod(receiver, spec.name, spec.buildParameters(syncCallback))).toBeInstanceOf(PendingResult);
        expect(invokeMethod(receiver, spec.name, spec.buildParameters(asyncCallback))).toBeInstanceOf(PendingResult);
      }
    });

    it('calls the callback once with the payload of the variant', async () => {
      const payload = {
        label: 'payload',
      };
      const callback = vi.fn<Callback>(spec.produce);
      const receiver = pend(buildReceiver(spec.activeKind, payload));

      await invokeMethod(receiver, spec.name, spec.buildParameters(callback));

      expect(callback).toHaveBeenCalledExactlyOnceWith(payload);
    });

    it('matches the settled result for a sync callback', async () => {
      for (const receiver of RECEIVERS) {
        const settled = invokeMethod(receiver, spec.name, spec.buildParameters(spec.produce));
        const pending = invokeMethod(pend(receiver), spec.name, spec.buildParameters(spec.produce));

        expect(await pending).toEqual(await settled);
      }
    });

    it('matches the settled result for an async callback', async () => {
      const produceAsync = liftAsync(spec.produce);

      for (const receiver of RECEIVERS) {
        const settled = invokeMethod(receiver, spec.name, spec.buildParameters(spec.produce));
        const pending = invokeMethod(pend(receiver), spec.name, spec.buildParameters(produceAsync));
        const lifted = invokeMethod(receiver, spec.name, spec.buildParameters(produceAsync));

        expect(await pending).toEqual(await settled);
        expect(await lifted).toEqual(await settled);
      }
    });

    it('skips the callback and keeps the original for the other variants', async () => {
      for (const kind of KINDS.filter((candidate) => candidate !== spec.activeKind)) {
        const original = buildReceiver(kind, 'payload');
        const callback = vi.fn<Callback>(spec.produce);
        const asyncCallback = vi.fn<Callback>((input) => Promise.resolve(spec.produce(input)));

        const synced = invokeMethod(pend(original), spec.name, spec.buildParameters(callback));
        const asynced = invokeMethod(pend(original), spec.name, spec.buildParameters(asyncCallback));

        expect(await synced).toEqual(original);
        expect(await asynced).toEqual(original);
        expect(callback).not.toHaveBeenCalled();
        expect(asyncCallback).not.toHaveBeenCalled();
      }
    });

    it('returns a Defect with the original cause when the callback throws', async () => {
      const cause = new Error('thrown');
      const receiver = pend(buildReceiver(spec.activeKind, 1));
      const result = invokeMethod(receiver, spec.name, spec.buildParameters(() => {
        throw cause;
      }));

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(defect(cause));
    });

    it('returns a Defect with the original cause when the callback rejects', async () => {
      const cause = new Error('rejected');
      const receiver = pend(buildReceiver(spec.activeKind, 1));
      const result = invokeMethod(receiver, spec.name, spec.buildParameters(() => Promise.reject(cause)));

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(defect(cause));
    });

    it('waits for the pending value and for an async callback before settling', async () => {
      const order: string[] = [];
      const gate = createGate();
      const receiver = new PendingResult(gate.promise.then(() => buildReceiver(spec.activeKind, 1)));
      const result = invokeMethod(receiver, spec.name, spec.buildParameters((input) => {
        order.push('callback');

        return Promise.resolve(spec.produce(input));
      }));
      const settled = (async (): Promise<unknown> => {
        const awaited = await result;

        order.push('settled');

        return awaited;
      })();

      order.push('sync');
      gate.open();
      await settled;

      expect(order).toEqual([
        'sync',
        'callback',
        'settled',
      ]);
    });
  });
}

for (const spec of TERMINAL_SPECS) {
  describe(`${spec.name} on a pending value`, () => {
    it('returns a promise', async () => {
      const produced = invokeMethod(pend(ok(1)), spec.name, spec.parameters);

      expect(produced).toBeInstanceOf(Promise);
      await captureAsyncOutcome(produced);
    });

    it('resolves or rejects with the outcome of the settled method', async () => {
      for (const receiver of RECEIVERS) {
        const settled = captureOutcome(() => invokeMethod(receiver, spec.name, spec.parameters));
        const pending = await captureAsyncOutcome(invokeMethod(pend(receiver), spec.name, spec.parameters));

        expect(pending).toEqual(settled);
      }
    });
  });
}

describe('unwrapping an async chain', () => {
  it('gives the same value as the sync chain', async () => {
    const syncValue = Result.fromNullable(5, () => new Error('missing'))
      .flatMap((value) => Result.fromNullable(`${value}`, () => new Error('missing')))
      .unwrap();
    const asyncValue = await Result.fromNullable(5, () => new Error('missing'))
      .flatMap(async (value) => Promise.resolve(Result.fromNullable(`${value}`, () => new Error('missing'))))
      .unwrap();

    expect(asyncValue).toBe(syncValue);
  });

  it('rejects with the error the sync chain throws', async () => {
    const missing = new Error('missing');
    const syncOutcome = captureOutcome(() => Result.fromNullable(null, () => missing)
      .flatMap((value) => ok(String(value)))
      .unwrap());
    const asyncOutcome = await captureAsyncOutcome(Result.fromNullable(null, () => missing)
      .flatMap(async (value) => Promise.resolve(ok(String(value))))
      .unwrap());

    expect(asyncOutcome).toEqual(syncOutcome);
  });

  it('returns a promise even when the async callback was skipped', async () => {
    const unwrapped = err('failed')
      .map(async (value) => Promise.resolve(value))
      .unwrapOr('fallback');

    expect(unwrapped).toBeInstanceOf(Promise);
    expect(await unwrapped).toBe('fallback');
  });
});

describe('toAsync on a pending value', () => {
  it('returns a PendingResult that resolves to the same outcome', async () => {
    for (const receiver of RECEIVERS) {
      const result = pend(receiver).toAsync();

      expect(result).toBeInstanceOf(PendingResult);
      expect(await result).toEqual(receiver);
    }
  });
});

describe('flatMap and orElse on a pending value with a non-Result', () => {
  it('flatMap resolves to a Defect with a TypeError', async () => {
    for (const callback of NOT_A_RESULT_CALLBACKS) {
      const settled = await pend(ok(1)).flatMap(callback);

      expect(settled.isDefect()).toBe(true);
      expect(readCause(settled)).toBeInstanceOf(TypeError);
    }
  });

  it('orElse resolves to a Defect with a TypeError', async () => {
    for (const callback of NOT_A_RESULT_CALLBACKS) {
      const settled = await pend(err('failed')).orElse(callback);

      expect(settled.isDefect()).toBe(true);
      expect(readCause(settled)).toBeInstanceOf(TypeError);
    }
  });

  it('flatMap and orElse accept an AsyncResult', async () => {
    expect(await pend(ok(1)).flatMap(() => pend(ok(2)))).toEqual(ok(2));
    expect(await pend(ok(1)).flatMap(() => pend(err('inner')))).toEqual(err('inner'));
    expect(await pend(err('failed')).orElse(() => pend(ok(2)))).toEqual(ok(2));
  });
});

describe('flatMap with an error mapper on a pending value', () => {
  it('maps the error of an Err that the callback returns', async () => {
    expect(await pend(ok(1)).flatMap(() => err('inner'), () => 'mapped')).toEqual(err('mapped'));
  });

  it('keeps an Err from before the step', async () => {
    expect(await pend(err('earlier')).flatMap(() => err('inner'), () => 'mapped')).toEqual(err('earlier'));
  });
});

describe('chaining on a pending value', () => {
  it('runs a long chain of mixed sync and async callbacks in order', async () => {
    const result = await ok(1)
      .map((value) => Promise.resolve(value + 1))
      .flatMap((value) => ok(value * 10))
      .filter((value) => value > 5, () => 'too small')
      .tap(() => Promise.resolve('effect'))
      .map((value) => String(value));

    expect(result).toEqual(ok('20'));
  });

  it('recovers along the chain', async () => {
    const result = await Result.fromPromise(Promise.reject(new Error('boom')))
      .recoverDefect(() => 'recovered')
      .flatMap((value) => err(value))
      .recover((error) => `${error}!`)
      .mapErr(() => 'unreachable');

    expect(result).toEqual(ok('recovered!'));
  });

  it('passes an Err through the whole value chain untouched', async () => {
    const callback = vi.fn<Callback>(wrap);
    const toResult = vi.fn<(input: unknown) => UnknownResult>(chainOne);
    const toBoolean = vi.fn<(input: unknown) => boolean>(isNumber);
    const result = await pend(err('failed'))
      .map(callback)
      .flatMap(toResult)
      .filter(toBoolean, callback)
      .tap(callback)
      .tapDefect(callback)
      .recoverDefect(callback)
      .catchDefect(callback);

    expect(result).toEqual(err('failed'));
    expect(callback).not.toHaveBeenCalled();
    expect(toResult).not.toHaveBeenCalled();
    expect(toBoolean).not.toHaveBeenCalled();
  });

  it('passes a Defect through the whole error chain untouched', async () => {
    const cause = new Error('boom');
    const callback = vi.fn<Callback>(wrap);
    const toResult = vi.fn<(input: unknown) => UnknownResult>(chainOne);
    const toBoolean = vi.fn<(input: unknown) => boolean>(isNumber);
    const result = await pend(defect(cause))
      .mapErr(callback)
      .tapErr(callback)
      .recover(callback)
      .recoverIf(toBoolean, callback)
      .orElse(toResult);

    expect(result).toEqual(defect(cause));
    expect(callback).not.toHaveBeenCalled();
    expect(toResult).not.toHaveBeenCalled();
    expect(toBoolean).not.toHaveBeenCalled();
  });
});

describe('an AsyncResult never rejects', () => {
  it('turns a rejecting fromPromise into a Defect', async () => {
    const cause = new Error('boom');

    expect(await Result.fromPromise(Promise.reject(cause))).toEqual(defect(cause));
  });

  it('lets a rejecting recoverDefect replace the cause of a Defect', async () => {
    const first = new Error('first');
    const second = new Error('second');
    const result = await pend(ok(1))
      .map(() => Promise.reject(first))
      .map(() => {
        throw second;
      })
      .recoverDefect(() => Promise.reject(second));

    expect(result).toEqual(defect(second));
  });

  it('does not trigger an unhandled rejection for an unawaited rejecting chain', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const chains = [
      pend(ok(1)).map(() => Promise.reject(new Error('map'))),
      pend(ok(1)).flatMap(() => Promise.reject(new Error('flatMap'))).map((value) => value),
      pend(err('failed')).orElse(() => Promise.reject(new Error('orElse'))).recover(() => 1),
      pend(ok(1)).map(() => {
        throw new Error('thrown');
      }),
      Result.fromPromise(Promise.reject(new Error('fromPromise'))),
      Result.fromPromise(Promise.reject(new Error('fromPromise')), (cause) => cause).tapErr(() => Promise.reject(new Error('tapErr'))),
    ];

    for (let turn = 0; turn < UNHANDLED_REJECTION_TURNS; turn += 1) {
      await waitForMacrotask();
    }

    process.off('unhandledRejection', onUnhandledRejection);

    for (const chain of chains) {
      expect(chain).toBeInstanceOf(PendingResult);
    }

    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });
});

describe('laws on AsyncResult', () => {
  const callbackPairs: ReadonlyArray<readonly [(value: unknown) => ResultLike, (value: unknown) => ResultLike]> = [
    [
      chainOne,
      chainTwo,
    ],
    [
      chainOneAsync,
      chainTwo,
    ],
    [
      chainOne,
      chainTwoAsync,
    ],
  ];

  it('satisfies functor identity for map', async () => {
    for (const receiver of RECEIVERS) {
      expect(await pend(receiver).map((value) => value)).toEqual(receiver);
      expect(await pend(receiver).map((value) => Promise.resolve(value))).toEqual(receiver);
    }
  });

  it('satisfies functor composition for map', async () => {
    for (const receiver of RECEIVERS) {
      const composed = await pend(receiver).map(wrap).map(describeValue);
      const direct = await pend(receiver).map((value) => describeValue(wrap(value)));
      const asynced = await pend(receiver).map((value) => Promise.resolve(wrap(value))).map(describeValue);

      expect(composed).toEqual(direct);
      expect(asynced).toEqual(direct);
    }
  });

  it('satisfies functor composition for map with a callback that returns a Result', async () => {
    for (const receiver of RECEIVERS) {
      const composed = await pend(receiver).map(chainOne).map(describeValue);
      const direct = await pend(receiver).map((value) => describeValue(chainOne(value)));

      expect(composed).toEqual(direct);
    }
  });

  it('agrees flatTap with flatMap that keeps the value', async () => {
    for (const [step] of callbackPairs) {
      for (const receiver of RECEIVERS) {
        const tapped = await pend(receiver).flatTap(step);
        const kept = await pend(receiver).flatMap((value) => pend(ok(value)).flatMap(step).map(() => value));

        expect(tapped).toEqual(kept);
      }
    }
  });

  it('satisfies monad left identity for flatMap', async () => {
    for (const sample of samples) {
      expect(await pend(ok(sample)).flatMap(chainOne)).toEqual(chainOne(sample));
      expect(await pend(ok(sample)).flatMap(chainOneAsync)).toEqual(chainOne(sample));
      expect(await pend(ok(sample)).flatMap(chainTwo)).toEqual(chainTwo(sample));
    }
  });

  it('satisfies monad right identity for flatMap', async () => {
    for (const receiver of RECEIVERS) {
      expect(await pend(receiver).flatMap((value) => ok(value))).toEqual(receiver);
      expect(await pend(receiver).flatMap((value) => pend(ok(value)))).toEqual(receiver);
    }
  });

  it('satisfies monad associativity for flatMap', async () => {
    for (const [first, second] of callbackPairs) {
      for (const receiver of RECEIVERS) {
        const chained = await pend(receiver).flatMap(first).flatMap(second);
        const nested = await pend(receiver).flatMap((value) => pend(ok(value)).flatMap(first).flatMap(second));

        expect(chained).toEqual(nested);
      }
    }
  });
});

interface OtherSpec {
  name: 'and' | 'or' | 'zip';
  invoke(receiver: object, other: unknown): unknown;
}

const OTHER_SPECS: readonly OtherSpec[] = [
  {
    name: 'and',
    invoke: (receiver, other) => invokeMethod(receiver, 'and', [other]),
  },
  {
    name: 'zip',
    invoke: (receiver, other) => invokeMethod(receiver, 'zip', [other]),
  },
];

const OTHER_RESULTS: readonly UnknownResult[] = [
  ok('other'),
  ok(undefined),
  err('other failed'),
  defect(new Error('other defect')),
];

function notAResult(): UnknownResult;
function notAResult(): unknown {
  return 5;
}

describe('and and zip on a pending value', () => {
  it('installs and and zip as chain methods', () => {
    expect(typeof Reflect.get(PendingResult.prototype, 'and')).toBe('function');
    expect(typeof Reflect.get(PendingResult.prototype, 'zip')).toBe('function');
    expect(Object.keys(PendingResult.prototype)).toEqual([]);
  });

  it('does not install toJSON or the iterator', () => {
    expect(Reflect.has(PendingResult.prototype, 'toJSON')).toBe(false);
    expect(Reflect.has(PendingResult.prototype, Symbol.iterator)).toBe(false);
  });

  for (const spec of OTHER_SPECS) {
    describe(`${spec.name} with another Result`, () => {
      it('returns a PendingResult for every variant and every kind of other', () => {
        for (const kind of KINDS) {
          const receiver = pend(buildReceiver(kind, 1));

          for (const other of OTHER_RESULTS) {
            expect(spec.invoke(receiver, other)).toBeInstanceOf(PendingResult);
            expect(spec.invoke(receiver, Promise.resolve(other))).toBeInstanceOf(PendingResult);
            expect(spec.invoke(receiver, pend(other))).toBeInstanceOf(PendingResult);
          }
        }
      });

      it('matches the settled result for a settled, a promised and a pending other', async () => {
        for (const receiver of RECEIVERS) {
          for (const other of OTHER_RESULTS) {
            const expected = await spec.invoke(receiver, other);

            expect(await spec.invoke(pend(receiver), other)).toEqual(expected);
            expect(await spec.invoke(pend(receiver), Promise.resolve(other))).toEqual(expected);
            expect(await spec.invoke(pend(receiver), pend(other))).toEqual(expected);
            expect(await spec.invoke(receiver, Promise.resolve(other))).toEqual(expected);
          }
        }
      });

      it('returns a Defect with the reason when the other rejects', async () => {
        const cause = new Error('rejected');
        const result = spec.invoke(pend(ok(1)), Promise.reject(cause));

        expect(result).toBeInstanceOf(PendingResult);
        expect(await result).toEqual(defect(cause));
      });

      it('returns a Defect with a TypeError when the other is not a Result', async () => {
        const result = await spec.invoke(pend(ok(1)), notAResult());

        expect(result).toEqual(defect(expect.any(TypeError)));
      });

      it('keeps an Err and a Defect of the receiver', async () => {
        const failure = new Error('failed');

        expect(await spec.invoke(pend(err('failed')), ok('other'))).toEqual(err('failed'));
        expect(await spec.invoke(pend(defect(failure)), ok('other'))).toEqual(defect(failure));
      });
    });
  }
});

describe('or on a pending value', () => {
  const spec = {
    name: 'or',
    invoke: (receiver: object, other: unknown): unknown => invokeMethod(receiver, 'or', [other]),
  } satisfies OtherSpec;

  it('installs or as a chain method', () => {
    expect(typeof Reflect.get(PendingResult.prototype, 'or')).toBe('function');
  });

  it('returns a PendingResult for every variant and every kind of other', () => {
    for (const kind of KINDS) {
      const receiver = pend(buildReceiver(kind, 1));

      for (const other of OTHER_RESULTS) {
        expect(spec.invoke(receiver, other)).toBeInstanceOf(PendingResult);
        expect(spec.invoke(receiver, Promise.resolve(other))).toBeInstanceOf(PendingResult);
        expect(spec.invoke(receiver, pend(other))).toBeInstanceOf(PendingResult);
      }
    }
  });

  it('matches the settled result for a settled, a promised and a pending other', async () => {
    for (const receiver of RECEIVERS) {
      for (const other of OTHER_RESULTS) {
        const expected = await spec.invoke(receiver, other);

        expect(await spec.invoke(pend(receiver), other)).toEqual(expected);
        expect(await spec.invoke(pend(receiver), Promise.resolve(other))).toEqual(expected);
        expect(await spec.invoke(pend(receiver), pend(other))).toEqual(expected);
        expect(await spec.invoke(receiver, Promise.resolve(other))).toEqual(expected);
      }
    }
  });

  it('returns a Defect with the reason when the other rejects', async () => {
    const cause = new Error('rejected');
    const result = spec.invoke(pend(err('failed')), Promise.reject(cause));

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(defect(cause));
  });

  it('returns a Defect with a TypeError when the other is not a Result', async () => {
    const result = await spec.invoke(pend(err('failed')), notAResult());

    expect(result).toEqual(defect(expect.any(TypeError)));
  });

  it('keeps an Ok and a Defect of the receiver', async () => {
    const failure = new Error('failed');

    expect(await spec.invoke(pend(ok(1)), ok('other'))).toEqual(ok(1));
    expect(await spec.invoke(pend(defect(failure)), ok('other'))).toEqual(defect(failure));
  });
});
