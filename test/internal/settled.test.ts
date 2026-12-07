import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  isPending,
  isSettled,
  makeSettledAwaitable,
  SETTLED_BRAND,
} from '#lonad/internal/settled';

class Box {
  readonly label: string;
  readonly count: number;

  constructor(label: string, count: number) {
    this.label = label;
    this.count = count;
  }
}

class Other {
  readonly label = 'other';
}

makeSettledAwaitable(Box.prototype);

function settle(box: Box): Promise<Box> {
  return Promise.resolve(box);
}

describe('makeSettledAwaitable', () => {
  it('makes the instances awaitable', async () => {
    const copy = await settle(new Box('a', 1));

    expect(copy).toBeInstanceOf(Box);
  });

  it('resolves to a frozen copy', async () => {
    const copy = await settle(new Box('a', 1));

    expect(Object.isFrozen(copy)).toBe(true);
  });

  it('resolves to a copy with the same prototype', async () => {
    const original = new Box('a', 1);
    const copy = await settle(original);

    expect(Reflect.getPrototypeOf(copy)).toBe(Reflect.getPrototypeOf(original));
  });

  it('resolves to a copy with the same own fields', async () => {
    const copy = await settle(new Box('a', 1));

    expect(copy.label).toBe('a');
    expect(copy.count).toBe(1);
  });

  it('resolves to a copy whose own then is undefined', async () => {
    const copy = await settle(new Box('a', 1));

    expect(Object.hasOwn(copy, 'then')).toBe(true);
    expect(Reflect.get(copy, 'then')).toBeUndefined();
  });

  it('keeps the original awaitable', () => {
    const original = new Box('a', 1);

    expect(typeof Reflect.get(original, 'then')).toBe('function');
  });

  it('resolves to a copy that is not the original', async () => {
    const original = new Box('a', 1);
    const copy = await settle(original);

    expect(copy).not.toBe(original);
  });

  it('marks the prototype with the brand', () => {
    expect(SETTLED_BRAND in new Box('a', 1)).toBe(true);
  });

  it('does not mark other prototypes', () => {
    expect(SETTLED_BRAND in new Other()).toBe(false);
  });

  it('rejects an instance of another class', () => {
    expect(isSettled(new Other())).toBe(false);
  });

  it.each([
    null,
    undefined,
    1,
    'text',
  ])('rejects the primitive %s', (value) => {
    expect(isSettled(value)).toBe(false);
  });
});

describe('isPending', () => {
  it('accepts a native promise', () => {
    expect(isPending(Promise.resolve(1))).toBe(true);
  });

  it('accepts a custom thenable', () => {
    const thenable = {
      then: (): void => undefined,
    };

    expect(isPending(thenable)).toBe(true);
  });

  it('rejects a settled value', () => {
    expect(isPending(new Box('a', 1))).toBe(false);
  });

  it.each([
    null,
    undefined,
    1,
    'text',
    {},
    [],
  ])('rejects the plain value %s', (value) => {
    expect(isPending(value)).toBe(false);
  });
});
