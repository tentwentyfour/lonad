import {
  describe,
  expect,
  it,
  vi,
} from 'vitest';

import { skip } from '#lonad/internal/skip';

const settled = Object.freeze({
  label: 'settled',
});

function wrapPending(produced: PromiseLike<unknown>): unknown {
  return {
    produced,
  };
}

describe('skip', () => {
  it('returns the settled value when no input is async', () => {
    const settle = vi.fn<(produced: PromiseLike<unknown>) => unknown>(wrapPending);

    expect(skip(settled, [() => 1, 'value'], settle)).toBe(settled);
    expect(settle).not.toHaveBeenCalled();
  });

  it('returns the settled value for no input', () => {
    expect(skip(settled, [], wrapPending)).toBe(settled);
  });

  it('settles a promise of the settled value for an async function', async () => {
    const settle = vi.fn<(produced: PromiseLike<unknown>) => unknown>(wrapPending);
    const result = skip(settled, [() => 1, async () => Promise.resolve(1)], settle);

    expect(settle).toHaveBeenCalledOnce();
    expect(result).toEqual({
      produced: settle.mock.calls[0]?.[0],
    });
    expect(await settle.mock.calls[0]?.[0]).toBe(settled);
  });

  it('settles a promise of the settled value for a promise input', () => {
    const settle = vi.fn<(produced: PromiseLike<unknown>) => unknown>(wrapPending);

    skip(settled, [Promise.resolve(1)], settle);

    expect(settle).toHaveBeenCalledOnce();
  });

  it('keeps the settled value for a plain function that returns a promise', () => {
    expect(skip(settled, [() => Promise.resolve(1)], wrapPending)).toBe(settled);
  });
});
