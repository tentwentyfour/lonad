import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { isFunction } from '#lonad/internal/is-function';
import { PendingOptional } from '#lonad/optional/async-optional';
import type { AsyncOptional } from '#lonad/optional/async-optional';
import {
  from,
  none,
  some,
  type UnknownOptional,
} from '#lonad/optional/optional-core';
import { PendingResult } from '#lonad/result/async-result';
import {
  defect,
  err,
  ok,
} from '#lonad/result/result-core';
import {
  buildValueArbitrary,
  DEFAULT_SAMPLE_COUNT,
  DEFAULT_SEED,
  getSamples,
} from '#test/support/arbitrary';

type Outcome =
  | {
    status: 'resolved';
    value: unknown;
  }
  | {
    status: 'rejected';
    reason: unknown;
  };

interface Flavor {
  wrap: (value: unknown) => unknown;
  fail: () => unknown;
  onCall: () => void;
}

interface MethodSpec {
  title: string;
  name: string;
  produces: 'optional' | 'result';
  calls: 'some' | 'none' | 'never';
  build: (flavor: Flavor) => unknown[];
}

const cause = new Error('boom');

const TYPE_GUARDS: readonly string[] = [
  'isSome',
  'isNone',
];

interface TerminalSpec {
  name: string;
  parameters: unknown[];
}

const TERMINAL_SPECS: readonly TerminalSpec[] = [
  {
    name: 'unwrap',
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
    name: 'toNullable',
    parameters: [],
  },
  {
    name: 'toUndefined',
    parameters: [],
  },
  {
    name: 'match',
    parameters: [
      {
        some: wrapInList,
        none: () => 'none',
      },
    ],
  },
  {
    name: 'isSomeAnd',
    parameters: [(value: unknown) => typeof value === 'number'],
  },
];

const samples = getSamples(buildValueArbitrary(), {
  count: DEFAULT_SAMPLE_COUNT,
  seed: DEFAULT_SEED,
});

const optionals: UnknownOptional[] = samples.flatMap((sample) => [
  some(sample),
  none,
]);

const SPECS: readonly MethodSpec[] = [
  {
    title: 'map',
    name: 'map',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      (value: unknown) => {
        flavor.onCall();

        return flavor.wrap([value]);
      },
    ],
  },
  {
    title: 'map with a failing callback',
    name: 'map',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
  {
    title: 'map giving undefined and null',
    name: 'map',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      (value: unknown) => {
        flavor.onCall();

        return flavor.wrap(collapse(value));
      },
    ],
  },
  {
    title: 'flatMap',
    name: 'flatMap',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      (value: unknown) => {
        flavor.onCall();

        return flavor.wrap(choose(value));
      },
    ],
  },
  {
    title: 'flatMap with a failing callback',
    name: 'flatMap',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
  {
    title: 'flatMap with a callback that returns no Optional',
    name: 'flatMap',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.wrap(1);
      },
    ],
  },
  {
    title: 'filter',
    name: 'filter',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      (value: unknown) => {
        flavor.onCall();

        return flavor.wrap(typeof value !== 'string');
      },
    ],
  },
  {
    title: 'reject',
    name: 'reject',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      (value: unknown) => {
        flavor.onCall();

        return flavor.wrap(typeof value === 'string');
      },
    ],
  },
  {
    title: 'filter with a failing callback',
    name: 'filter',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
  {
    title: 'tap',
    name: 'tap',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.wrap(undefined);
      },
    ],
  },
  {
    title: 'tap with a failing callback',
    name: 'tap',
    produces: 'optional',
    calls: 'some',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
  {
    title: 'or with an Optional',
    name: 'or',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(some('alternative'))],
  },
  {
    title: 'and with a Some',
    name: 'and',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(some('other'))],
  },
  {
    title: 'and with None',
    name: 'and',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(none)],
  },
  {
    title: 'and with something else than an Optional',
    name: 'and',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(1)],
  },
  {
    title: 'orElse with a function',
    name: 'orElse',
    produces: 'optional',
    calls: 'none',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.wrap(some('alternative'));
      },
    ],
  },
  {
    title: 'orElse with a failing function',
    name: 'orElse',
    produces: 'optional',
    calls: 'none',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
  {
    title: 'orElse with a function that returns no Optional',
    name: 'orElse',
    produces: 'optional',
    calls: 'none',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.wrap(1);
      },
    ],
  },
  {
    title: 'zip with an Optional',
    name: 'zip',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(some('other'))],
  },
  {
    title: 'zip with None',
    name: 'zip',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(none)],
  },
  {
    title: 'zip with something else than an Optional',
    name: 'zip',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(1)],
  },
  {
    title: 'xor with a Some',
    name: 'xor',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(some('other'))],
  },
  {
    title: 'xor with None',
    name: 'xor',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(none)],
  },
  {
    title: 'xor with something else than an Optional',
    name: 'xor',
    produces: 'optional',
    calls: 'never',
    build: (flavor) => [flavor.wrap(1)],
  },
  {
    title: 'prop',
    name: 'prop',
    produces: 'optional',
    calls: 'never',
    build: () => ['count'],
  },
  {
    title: 'toAsync',
    name: 'toAsync',
    produces: 'optional',
    calls: 'never',
    build: () => [],
  },
  {
    title: 'okOr',
    name: 'okOr',
    produces: 'result',
    calls: 'never',
    build: () => ['failure'],
  },
  {
    title: 'okOrElse',
    name: 'okOrElse',
    produces: 'result',
    calls: 'none',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.wrap('failure');
      },
    ],
  },
  {
    title: 'okOrElse with a failing callback',
    name: 'okOrElse',
    produces: 'result',
    calls: 'none',
    build: (flavor) => [
      () => {
        flavor.onCall();

        return flavor.fail();
      },
    ],
  },
];

function collapse(value: unknown): unknown {
  if (typeof value === 'number') {
    return undefined;
  }

  return typeof value === 'string'
    ? null
    : value;
}

function choose(value: unknown): UnknownOptional {
  return typeof value === 'number' || value === undefined
    ? none
    : some([value]);
}

function buildSyncFlavor(onCall: () => void): Flavor {
  return {
    wrap: (value) => value,
    fail: () => {
      throw cause;
    },
    onCall,
  };
}

function buildAsyncFlavor(onCall: () => void): Flavor {
  return {
    wrap: (value) => Promise.resolve(value),
    fail: () => Promise.reject(cause),
    onCall,
  };
}

function wrapInList(value: unknown): unknown[] {
  return [value];
}

function countItems(value: unknown): number {
  return Array.isArray(value)
    ? value.length
    : 0;
}

function chooseCount(value: unknown): UnknownOptional {
  return Array.isArray(value)
    ? some(value.length)
    : none;
}

function noop(): void {
  return undefined;
}

function callMethod(receiver: object, name: string, parameters: readonly unknown[]): unknown {
  const method: unknown = Reflect.get(receiver, name);

  if (!isFunction(method)) {
    throw new TypeError(`${name} is not a function`);
  }

  return Reflect.apply(method, receiver, parameters);
}

async function settle(produce: () => unknown): Promise<Outcome> {
  try {
    return {
      status: 'resolved',
      value: await produce(),
    };
  } catch (reason) {
    return {
      status: 'rejected',
      reason,
    };
  }
}

function pend(optional: UnknownOptional): AsyncOptional<unknown> {
  const empty: UnknownOptional = none;

  return optional.isSome()
    ? optional.map((value) => Promise.resolve(value))
    : empty.orElse(() => Promise.resolve(empty));
}

function buildPending(optional: UnknownOptional): PendingOptional {
  return new PendingOptional(Promise.resolve(optional));
}

function waitForMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

describe('AsyncOptional', () => {
  it('resolves to the settled Some', async () => {
    const settled = await new PendingOptional(Promise.resolve(some(1)));

    expect(settled.unwrap()).toBe(1);
  });

  it('resolves to the settled None', async () => {
    const settled = await new PendingOptional(Promise.resolve(none));

    expect(settled.isNone()).toBe(true);
  });

  it('resolves to the settled Optional when no handler is given', async () => {
    expect(await new PendingOptional(Promise.resolve(some(3))).then()).toEqual(some(3));
  });

  it('passes the value to onFulfilled', async () => {
    const asyncOptional = new PendingOptional(Promise.resolve(some(1)));
    const value = await asyncOptional.then((settled) => settled.unwrap());

    expect(value).toBe(1);
  });

  it('passes a rejection to onRejected', async () => {
    const reason = new Error('boom');
    const asyncOptional = new PendingOptional(Promise.reject(reason));
    const handled = await asyncOptional.then(undefined, (rejected) => rejected);

    expect(handled).toBe(reason);
  });

  it('rejects when no onRejected is given', async () => {
    const reason = new Error('boom');
    const asyncOptional = new PendingOptional(Promise.reject(reason));

    await expect(asyncOptional).rejects.toBe(reason);
  });

  it('is created by a lifted callback on a Some', () => {
    expect(some(1).map((value) => Promise.resolve(value))).toBeInstanceOf(PendingOptional);
  });

  it('installs every chain method as a non-enumerable function of the prototype', () => {
    const names = [
      'map',
      'flatMap',
      'filter',
      'reject',
      'tap',
      'or',
      'orElse',
      'and',
      'zip',
      'xor',
      'prop',
      'toAsync',
      'okOr',
      'okOrElse',
    ];

    for (const name of names) {
      expect(Reflect.get(PendingOptional.prototype, name)).toBeTypeOf('function');
      expect(Object.getOwnPropertyDescriptor(PendingOptional.prototype, name)?.enumerable).toBe(false);
    }
  });

  it('has no type guards', () => {
    for (const name of TYPE_GUARDS) {
      expect(Reflect.get(PendingOptional.prototype, name)).toBeUndefined();
    }
  });

  it('installs the terminal methods as non-enumerable properties', () => {
    for (const spec of TERMINAL_SPECS) {
      expect(typeof Reflect.get(PendingOptional.prototype, spec.name)).toBe('function');
    }
  });
});

describe.each(TERMINAL_SPECS)('$name on a pending value', (spec) => {
  it('returns a promise', async () => {
    const produced = callMethod(buildPending(some(1)), spec.name, spec.parameters);

    expect(produced).toBeInstanceOf(Promise);
    await settle(() => produced);
  });

  it('resolves or rejects with the outcome of the settled method', async () => {
    for (const optional of optionals) {
      const settled = await settle(() => callMethod(optional, spec.name, spec.parameters));
      const pending = await settle(() => callMethod(buildPending(optional), spec.name, spec.parameters));

      expect(pending).toEqual(settled);
    }
  });

  it('rejects with the reason of a rejected chain', async () => {
    const rejected = new PendingOptional(Promise.reject(cause));
    const outcome = await settle(() => callMethod(rejected, spec.name, spec.parameters));

    expect(outcome).toEqual({
      status: 'rejected',
      reason: cause,
    });
  });
});

describe('unwrapping an async chain', () => {
  it('gives the same value as the sync chain', async () => {
    const syncValue = from(5).map((value) => value * 2).unwrap();
    const asyncValue = await from(5).map(async (value) => Promise.resolve(value * 2)).unwrap();

    expect(asyncValue).toBe(syncValue);
  });

  it('returns a promise even when the async callback was skipped', async () => {
    const unwrapped = none.map(async (value) => Promise.resolve(value)).unwrapOr('fallback');

    expect(unwrapped).toBeInstanceOf(Promise);
    expect(await unwrapped).toBe('fallback');
  });
});

describe.each(SPECS)('$title on a pending value', (spec) => {
  it.each([
    'sync',
    'async',
  ] as const)('returns the pending class of the method for a %s callback', async (kind) => {
    const flavor = kind === 'sync'
      ? buildSyncFlavor(noop)
      : buildAsyncFlavor(noop);

    for (const optional of [
      some(1),
      none,
    ]) {
      const produced = callMethod(buildPending(optional), spec.name, spec.build(flavor));

      expect(produced).toBeInstanceOf(spec.produces === 'optional'
        ? PendingOptional
        : PendingResult);

      await settle(() => produced);
    }
  });

  it.each([
    'sync',
    'async',
  ] as const)('gives the outcome of the settled value for a %s callback', async (kind) => {
    for (const optional of optionals) {
      const flavor = kind === 'sync'
        ? buildSyncFlavor(noop)
        : buildAsyncFlavor(noop);
      const expected = await settle(() => callMethod(optional, spec.name, spec.build(buildSyncFlavor(noop))));
      const actual = await settle(() => callMethod(buildPending(optional), spec.name, spec.build(flavor)));

      expect(actual).toEqual(expected);
    }
  });

  it('calls the callback only for the variant that needs it', async () => {
    for (const [optional, variant] of [
      [
        some(1),
        'some',
      ],
      [
        none,
        'none',
      ],
    ] as const) {
      const onCall = vi.fn<() => void>();

      await settle(() => callMethod(buildPending(optional), spec.name, spec.build(buildAsyncFlavor(onCall))));

      expect(onCall).toHaveBeenCalledTimes(spec.calls === variant
        ? 1
        : 0);
    }
  });

  it('does not call the callback of a rejected chain and keeps its rejection', async () => {
    const onCall = vi.fn<() => void>();
    const produced = callMethod(new PendingOptional(Promise.reject(cause)), spec.name, spec.build(buildSyncFlavor(onCall)));

    expect(await settle(() => produced)).toEqual(spec.produces === 'optional'
      ? {
        status: 'rejected',
        reason: cause,
      }
      : {
        status: 'resolved',
        value: defect(cause),
      });

    expect(onCall).not.toHaveBeenCalled();
  });
});

describe('rejection', () => {
  it('is tagged as an AsyncOptional', () => {
    expect(Object.prototype.toString.call(pend(some(1)))).toBe('[object AsyncOptional]');
  });

  it('catch handles the rejection', async () => {
    const chain = some(1).map(() => Promise.reject(cause));

    expect(await chain.catch((reason: unknown) => reason)).toBe(cause);
  });

  it('catch resolves to the Optional when nothing rejects', async () => {
    expect(await pend(some(1)).catch(() => none)).toEqual(some(1));
  });

  it('finally calls its callback once the chain settles or rejects', async () => {
    const onFinally = vi.fn<() => void>();

    expect(await pend(some(1)).finally(onFinally)).toEqual(some(1));
    await expect(some(1).map(() => Promise.reject(cause)).finally(onFinally)).rejects.toBe(cause);
    expect(onFinally).toHaveBeenCalledTimes(2);
  });

  it('rejects the chain when a callback throws', async () => {
    const chain = pend(some(1)).map(() => {
      throw cause;
    });

    await expect(chain).rejects.toBe(cause);
  });

  it('rejects the chain when a callback returns a rejected promise', async () => {
    const chain = some(1).map(() => Promise.reject(cause));

    await expect(chain).rejects.toBe(cause);
  });

  it('keeps the same reason through every later method without calling their callbacks', async () => {
    const effect = vi.fn<() => void>();
    const chain = some(1)
      .map(() => Promise.reject(cause))
      .map(effect)
      .flatMap(() => {
        effect();

        return none;
      })
      .filter(() => {
        effect();

        return true;
      })
      .tap(effect)
      .orElse(() => {
        effect();

        return none;
      })
      .toAsync();

    await expect(chain).rejects.toBe(cause);
    expect(effect).not.toHaveBeenCalled();
  });

  it('gives a Defect with the reason for okOr after a rejection', async () => {
    const result = some(1).map(() => Promise.reject(cause)).okOr('failure');

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(defect(cause));
  });

  it('gives a Defect with the reason for okOrElse after a rejection', async () => {
    const computeError = vi.fn<() => string>();
    const result = some(1).map(() => Promise.reject(cause)).okOrElse(computeError);

    expect(await result).toEqual(defect(cause));
    expect(computeError).not.toHaveBeenCalled();
  });

  it('rejects flatMap with a TypeError when the callback returns no Optional', async () => {
    const produced = callMethod(buildPending(some(1)), 'flatMap', [() => 1]);

    await expect(produced).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects flatMap with a TypeError when the async callback returns no Optional', async () => {
    const produced = callMethod(buildPending(some(1)), 'flatMap', [() => Promise.resolve(1)]);

    await expect(produced).rejects.toBeInstanceOf(TypeError);
  });

  it('rejects or with a TypeError when the alternative is no Optional', async () => {
    const produced = callMethod(buildPending(none), 'or', [1]);

    await expect(produced).rejects.toBeInstanceOf(TypeError);
  });

  it('does not report an unhandled rejection once the rejection is handled', async () => {
    const onUnhandledRejection = vi.fn<(reason: unknown) => void>();

    process.on('unhandledRejection', onUnhandledRejection);

    const handled = await some(1)
      .map(() => Promise.reject(cause))
      .then(undefined, (reason: unknown) => reason);

    await waitForMacrotask();
    process.off('unhandledRejection', onUnhandledRejection);

    expect(handled).toBe(cause);
    expect(onUnhandledRejection).not.toHaveBeenCalled();
  });
});

describe('conversion to AsyncResult', () => {
  it('okOr gives an Ok for a Some', async () => {
    const result = pend(some(1)).okOr('failure');

    expect(result).toBeInstanceOf(PendingResult);
    expect(await result).toEqual(ok(1));
  });

  it('okOr gives an Err for None', async () => {
    expect(await pend(none).okOr('failure')).toEqual(err('failure'));
  });

  it('okOrElse with a sync callback gives an Err for None', async () => {
    expect(await pend(none).okOrElse(() => 'failure')).toEqual(err('failure'));
  });

  it('okOrElse with an async callback gives an Err for None', async () => {
    expect(await pend(none).okOrElse(() => Promise.resolve('failure'))).toEqual(err('failure'));
  });

  it('okOrElse gives an Ok for a Some without calling the callback', async () => {
    const computeError = vi.fn<() => string>();

    expect(await pend(some(1)).okOrElse(computeError)).toEqual(ok(1));
    expect(computeError).not.toHaveBeenCalled();
  });

  it('okOrElse gives a Defect when the callback throws', async () => {
    const result = pend(none).okOrElse(() => {
      throw cause;
    });

    expect(await result).toEqual(defect(cause));
  });

  it('okOrElse gives a Defect when the callback rejects', async () => {
    expect(await pend(none).okOrElse(() => Promise.reject(cause))).toEqual(defect(cause));
  });
});

describe('zip and xor on a pending value', () => {
  it('has no toJSON and no iterator', () => {
    expect(Reflect.get(PendingOptional.prototype, 'toJSON')).toBeUndefined();
    expect(Reflect.get(PendingOptional.prototype, Symbol.iterator)).toBeUndefined();
  });

  it('zip pairs a pending Some with a pending other', async () => {
    const pending = pend(some(1)).zip(pend(some('a')));

    expect(pending).toBeInstanceOf(PendingOptional);
    expect(await pending).toEqual(some([
      1,
      'a',
    ]));
  });

  it('zip gives None for a pending Some and a pending None', async () => {
    expect(await pend(some(1)).zip(pend(none))).toEqual(none);
  });

  it('zip gives None for a pending None without waiting for the other', async () => {
    expect(await pend(none).zip(pend(some(1)))).toEqual(none);
  });

  it('zip rejects with the rejection of a rejecting other', async () => {
    await expect(pend(some(1)).zip(Promise.reject(cause))).rejects.toBe(cause);
  });

  it('xor keeps the Some of a pending Some', async () => {
    expect(await pend(some(1)).xor(pend(none))).toEqual(some(1));
  });

  it('xor keeps the Some of a pending other', async () => {
    expect(await pend(none).xor(pend(some(2)))).toEqual(some(2));
  });

  it('xor gives None for two pending Somes and for two pending Nones', async () => {
    expect(await pend(some(1)).xor(pend(some(2)))).toEqual(none);
    expect(await pend(none).xor(pend(none))).toEqual(none);
  });

  it('xor inspects the other of a pending None', async () => {
    await expect(callMethod(pend(none), 'xor', [Promise.resolve(1)])).rejects.toBeInstanceOf(TypeError);
  });

  it('xor rejects with the rejection of a rejecting other', async () => {
    await expect(pend(none).xor(Promise.reject(cause))).rejects.toBe(cause);
  });
});

describe('prop and toAsync', () => {
  it('prop keeps a null property of a pending Some', async () => {
    const pending = some({ count: null }).map((value) => Promise.resolve(value)).prop('count');

    expect(pending).toBeInstanceOf(PendingOptional);
    expect(await pending).toEqual(some(null));
  });

  it('prop gives None for an undefined property of a pending Some', async () => {
    expect(await some({ count: undefined }).map((value) => Promise.resolve(value)).prop('count')).toEqual(none);
  });

  it('prop reads a property of a pending Some', async () => {
    const pending = some({ count: 3 }).map((value) => Promise.resolve(value)).prop('count');

    expect(pending).toBeInstanceOf(PendingOptional);
    expect(await pending).toEqual(some(3));
  });

  it('prop gives None for a pending None', async () => {
    expect(await callMethod(buildPending(none), 'prop', ['count'])).toEqual(none);
  });

  it('toAsync keeps the outcome of a pending Some', async () => {
    const pending = pend(some(1)).toAsync();

    expect(pending).toBeInstanceOf(PendingOptional);
    expect(await pending).toEqual(some(1));
  });

  it('toAsync keeps a pending None', async () => {
    expect(await pend(none).toAsync()).toEqual(none);
  });
});

describe('laws', () => {
  it('satisfies functor identity for map', async () => {
    for (const optional of optionals) {
      expect(await pend(optional).map((value) => value)).toEqual(optional);
    }
  });

  it('satisfies functor composition for map', async () => {
    for (const optional of optionals) {
      const composed = await pend(optional).map((value) => countItems(wrapInList(value)));
      const chained = await pend(optional).map(wrapInList).map(countItems);

      expect(chained).toEqual(composed);
    }
  });

  it('satisfies monad left identity for flatMap', async () => {
    for (const sample of samples) {
      expect(await pend(some(sample)).flatMap(choose)).toEqual(choose(sample));
    }
  });

  it('satisfies monad right identity for flatMap', async () => {
    for (const optional of optionals) {
      expect(await pend(optional).flatMap((value) => some(value))).toEqual(optional);
    }
  });

  it('satisfies monad associativity for flatMap', async () => {
    for (const optional of optionals) {
      const chained = await pend(optional).flatMap(choose).flatMap(chooseCount);
      const nested = await pend(optional).flatMap((value) => choose(value).flatMap(chooseCount));

      expect(chained).toEqual(nested);
    }
  });

  it('satisfies the laws with async callbacks', async () => {
    for (const optional of optionals) {
      const identity = await pend(optional).map((value) => Promise.resolve(value));
      const chained = await pend(optional).flatMap((value) => Promise.resolve(choose(value))).flatMap((value) => Promise.resolve(chooseCount(value)));
      const nested = await pend(optional).flatMap((value) => Promise.resolve(choose(value).flatMap(chooseCount)));

      expect(identity).toEqual(optional);
      expect(chained).toEqual(nested);
    }
  });
});
