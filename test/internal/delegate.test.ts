import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import {
  installDelegates,
  toPromise,
} from '#lonad/internal/delegate';
import { isFunction } from '#lonad/internal/is-function';

interface Call {
  receiver: unknown;
  parameters: unknown[];
}

class FakePending {
  readonly #settled: PromiseLike<unknown>;

  constructor(settled: PromiseLike<unknown>) {
    this.#settled = settled;
  }

  then<Fulfilled = unknown, Rejected = never>(
    onFulfilled?: ((value: unknown) => Fulfilled | PromiseLike<Fulfilled>) | null,
    onRejected?: ((reason: unknown) => Rejected | PromiseLike<Rejected>) | null,
  ): PromiseLike<Fulfilled | Rejected> {
    return this.#settled.then(onFulfilled, onRejected);
  }
}

function buildPrototype(): object {
  class Pending extends FakePending {}

  return Pending.prototype;
}

function buildPending(prototype: object, settled: PromiseLike<unknown>): object {
  const pending = new FakePending(settled);

  Object.setPrototypeOf(pending, prototype);

  return pending;
}

function callDelegate(pending: object, name: string, parameters: unknown[]): unknown {
  const delegate: unknown = Reflect.get(pending, name);

  if (!isFunction(delegate)) {
    throw new TypeError(`${name} is not a function`);
  }

  return Reflect.apply(delegate, pending, parameters);
}

function buildRecorder(returned: unknown): {
  calls: Call[];
  settled: object;
} {
  const calls: Call[] = [];
  const settled = {
    greet(this: unknown, ...parameters: unknown[]): unknown {
      calls.push({
        receiver: this,
        parameters,
      });

      return returned;
    },
  };

  return {
    calls,
    settled,
  };
}

function waitForMacrotask(): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, 0);
  });
}

function noop(): void {
  return undefined;
}

function passThrough(produced: PromiseLike<unknown>): PromiseLike<unknown> {
  return produced;
}

describe('installDelegates', () => {
  it('installs one function per name', () => {
    const prototype = buildPrototype();

    installDelegates(prototype, [
      'first',
      'second',
    ], passThrough);

    expect(Reflect.get(prototype, 'first')).toBeTypeOf('function');
    expect(Reflect.get(prototype, 'second')).toBeTypeOf('function');
    expect(Reflect.get(prototype, 'first')).not.toBe(Reflect.get(prototype, 'second'));
  });

  it('installs nothing for an empty list of names', () => {
    const prototype = buildPrototype();
    const before = Object.getOwnPropertyNames(prototype);

    installDelegates(prototype, [], passThrough);

    expect(Object.getOwnPropertyNames(prototype)).toEqual(before);
  });

  it('installs only the given names', () => {
    const prototype = buildPrototype();
    const before = Object.getOwnPropertyNames(prototype);

    installDelegates(prototype, [
      'first',
      'second',
    ], passThrough);

    expect(Object.getOwnPropertyNames(prototype)).toEqual([
      ...before,
      'first',
      'second',
    ]);
  });

  it('installs non-enumerable delegates', () => {
    const prototype = buildPrototype();

    installDelegates(prototype, ['greet'], passThrough);

    expect(Object.getOwnPropertyDescriptor(prototype, 'greet')?.enumerable).toBe(false);
    expect(Object.keys(prototype)).toEqual([]);
  });

  it('does not touch the methods already on the prototype', () => {
    const prototype = buildPrototype();
    const then: unknown = Reflect.get(prototype, 'then');

    installDelegates(prototype, ['greet'], passThrough);

    expect(Reflect.get(prototype, 'then')).toBe(then);
  });

  it('waits for then before calling the method on the settled value', async () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');
    let resolve: (settled: object) => void = noop;
    const promise = new Promise<object>((resolvePromise) => {
      resolve = resolvePromise;
    });

    installDelegates(prototype, ['greet'], passThrough);

    const produced = callDelegate(buildPending(prototype, promise), 'greet', []);

    await waitForMacrotask();

    expect(recorder.calls).toHaveLength(0);

    resolve(recorder.settled);
    await produced;

    expect(recorder.calls).toHaveLength(1);
  });

  it('calls the same method on the settled value with the same arguments', async () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');
    const first = { label: 'first' };
    const second = [2];

    installDelegates(prototype, ['greet'], passThrough);
    await callDelegate(buildPending(prototype, Promise.resolve(recorder.settled)), 'greet', [
      first,
      second,
      undefined,
    ]);

    expect(recorder.calls).toHaveLength(1);
    expect(recorder.calls[0]?.parameters).toEqual([
      first,
      second,
      undefined,
    ]);
    expect(recorder.calls[0]?.parameters[0]).toBe(first);
    expect(recorder.calls[0]?.parameters[1]).toBe(second);
  });

  it('calls the method with the settled value as this', async () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');

    installDelegates(prototype, ['greet'], passThrough);
    await callDelegate(buildPending(prototype, Promise.resolve(recorder.settled)), 'greet', []);

    expect(recorder.calls[0]?.receiver).toBe(recorder.settled);
  });

  it('delegates every installed name to the method of the same name', async () => {
    const prototype = buildPrototype();
    const settled = {
      first: () => 'from first',
      second: () => 'from second',
    };

    installDelegates(prototype, [
      'first',
      'second',
    ], passThrough);

    const pending = buildPending(prototype, Promise.resolve(settled));

    expect(await callDelegate(pending, 'first', [])).toBe('from first');
    expect(await callDelegate(pending, 'second', [])).toBe('from second');
  });

  it('passes what the method returned to settle as a promise', async () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');
    const settle = vi.fn<(produced: PromiseLike<unknown>) => PromiseLike<unknown>>(passThrough);

    installDelegates(prototype, ['greet'], settle);

    const produced = callDelegate(buildPending(prototype, Promise.resolve(recorder.settled)), 'greet', []);

    expect(settle).toHaveBeenCalledTimes(1);
    expect(await settle.mock.calls[0]?.[0]).toBe('greeted');
    expect(await produced).toBe('greeted');
  });

  it('returns what settle returns', () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');
    const wrapped = { wrapped: true };

    installDelegates(prototype, ['greet'], () => wrapped);

    expect(callDelegate(buildPending(prototype, Promise.resolve(recorder.settled)), 'greet', [])).toBe(wrapped);
  });

  it('calls settle once per call of the delegate', async () => {
    const prototype = buildPrototype();
    const recorder = buildRecorder('greeted');
    const settle = vi.fn<(produced: PromiseLike<unknown>) => PromiseLike<unknown>>(passThrough);

    installDelegates(prototype, ['greet'], settle);

    const pending = buildPending(prototype, Promise.resolve(recorder.settled));

    await callDelegate(pending, 'greet', []);
    await callDelegate(pending, 'greet', []);

    expect(settle).toHaveBeenCalledTimes(2);
    expect(recorder.calls).toHaveLength(2);
  });

  it('rejects the produced promise when the settled value rejects', async () => {
    const prototype = buildPrototype();
    const reason = new Error('rejected');

    installDelegates(prototype, ['greet'], passThrough);

    const produced = callDelegate(buildPending(prototype, Promise.reject(reason)), 'greet', []);

    await expect(produced).rejects.toBe(reason);
  });

  it('rejects the produced promise when the method throws', async () => {
    const prototype = buildPrototype();
    const reason = new Error('thrown');
    const settled = {
      greet(): never {
        throw reason;
      },
    };

    installDelegates(prototype, ['greet'], passThrough);

    const produced = callDelegate(buildPending(prototype, Promise.resolve(settled)), 'greet', []);

    await expect(produced).rejects.toBe(reason);
  });
});

describe('toPromise', () => {
  it('returns a promise that resolves to the value of a promise-like', async () => {
    const produced = toPromise(new FakePending(Promise.resolve(1)));

    expect(produced).toBeInstanceOf(Promise);
    expect(await produced).toBe(1);
  });

  it('rejects with the reason of a rejected promise-like', async () => {
    const cause = new Error('rejected');

    await expect(toPromise(new FakePending(Promise.reject(cause)))).rejects.toBe(cause);
  });
});
