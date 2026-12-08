import {
  describe,
  expect,
  it,
} from 'vitest';

import {
  deserializeError,
  needsSerializing,
  serializeError,
} from '#lonad/internal/error-json';

class CustomError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CustomError';
  }
}

class CodedError extends Error {
  readonly code = 'NOT_FOUND';

  toJSON(): { code: string } {
    return { code: this.code };
  }
}

describe('needsSerializing', () => {
  it('is true for an Error without a toJSON method', () => {
    expect(needsSerializing(new TypeError('boom'))).toBe(true);
    expect(needsSerializing(new CustomError('boom'))).toBe(true);
  });

  it('is false for an Error with a toJSON method', () => {
    expect(needsSerializing(new CodedError('missing'))).toBe(false);
  });

  it('is false for a value that is not an Error', () => {
    expect(needsSerializing('boom')).toBe(false);
    expect(needsSerializing({ message: 'boom' })).toBe(false);
  });
});

describe('serializeError', () => {
  it('returns the name, the message and the stack', () => {
    const error = new TypeError('boom');

    expect(serializeError(error)).toEqual({
      name: 'TypeError',
      message: 'boom',
      stack: error.stack,
    });
  });

  it('returns a custom name', () => {
    expect(serializeError(new CustomError('custom')).name).toBe('CustomError');
  });

  it('returns an undefined stack when the error has none', () => {
    const error = new Error('no stack');

    Reflect.set(error, 'stack', undefined);

    expect(serializeError(error)).toEqual({
      name: 'Error',
      message: 'no stack',
      stack: undefined,
    });
  });

  it('drops the cause and the custom properties', () => {
    const error = new Error('outer', {
      cause: new Error('inner'),
    });

    Reflect.set(error, 'code', 'E_CODE');

    expect(Object.keys(serializeError(error))).toEqual([
      'name',
      'message',
      'stack',
    ]);
  });

  it('survives a JSON round trip', () => {
    const serialized = serializeError(new RangeError('range'));

    expect(JSON.parse(JSON.stringify(serialized))).toEqual(serialized);
  });
});

describe('deserializeError', () => {
  it('rebuilds an Error with the same name, message and stack', () => {
    const original = new CustomError('custom');
    const rebuilt = deserializeError(serializeError(original));

    expect(rebuilt).toBeInstanceOf(Error);
    expect(rebuilt).toHaveProperty('name', 'CustomError');
    expect(rebuilt).toHaveProperty('message', 'custom');
    expect(rebuilt).toHaveProperty('stack', original.stack);
  });

  it('rebuilds a plain Error rather than the original class', () => {
    const rebuilt = deserializeError(serializeError(new TypeError('type')));

    expect(rebuilt).not.toBeInstanceOf(TypeError);
    expect(Object.getPrototypeOf(rebuilt)).toBe(Error.prototype);
  });

  it('keeps the default name and stack when they are not strings', () => {
    const rebuilt = deserializeError({
      name: 1,
      message: 'only message',
      stack: null,
    });

    expect(rebuilt).toBeInstanceOf(Error);
    expect(rebuilt).toHaveProperty('name', 'Error');
    expect(rebuilt).toHaveProperty('message', 'only message');
    expect(Reflect.get(Object(rebuilt), 'stack')).toEqual(expect.stringContaining('only message'));
  });

  it('keeps the default name and stack when they are missing', () => {
    const rebuilt = deserializeError({
      message: 'bare',
    });

    expect(rebuilt).toBeInstanceOf(Error);
    expect(rebuilt).toHaveProperty('name', 'Error');
    expect(rebuilt).toHaveProperty('message', 'bare');
  });

  it('applies a string name and a string stack', () => {
    const rebuilt = deserializeError({
      name: 'Named',
      message: 'text',
      stack: 'custom stack',
    });

    expect(rebuilt).toHaveProperty('name', 'Named');
    expect(rebuilt).toHaveProperty('stack', 'custom stack');
  });

  it('returns a value without a string message as it is', () => {
    const withoutMessage = {
      name: 'Error',
    };
    const withNumberMessage = {
      message: 1,
    };
    const values: readonly unknown[] = [
      withoutMessage,
      withNumberMessage,
      'text',
      42,
      null,
      undefined,
      true,
    ];

    for (const value of values) {
      expect(deserializeError(value)).toBe(value);
    }
  });
});
