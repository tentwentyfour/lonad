import {
  describe,
  expect,
  it,
} from 'vitest';

import { describeValue } from '#lonad/internal/describe-value';

describe('describeValue', () => {
  it('quotes a string', () => {
    expect(describeValue('not found')).toBe('"not found"');
  });

  it('serializes an object', () => {
    expect(describeValue({ status: 404 })).toBe('{"status":404}');
  });

  it('gives the name and message of an Error', () => {
    expect(describeValue(new TypeError('bad input'))).toBe('TypeError: bad input');
  });

  it('falls back to the string form of a value without JSON', () => {
    expect(describeValue(undefined)).toBe('undefined');
    expect(describeValue(Symbol('key'))).toBe('Symbol(key)');
  });

  it('falls back to the string form of a value that cannot be serialized', () => {
    const circular: Record<string, unknown> = {};

    circular['self'] = circular;

    expect(describeValue(circular)).toBe('[object Object]');
    expect(describeValue(1n)).toBe('1');
  });

  it('gives the tag of a value whose string form throws', () => {
    expect(describeValue(withoutPrototype({}))).toBe('{}');
    expect(describeValue(withoutPrototype({ toJSON: throwing }))).toBe('[object Object]');
  });

  it('gives the tag of an Error whose message throws', () => {
    const broken = new Error('hidden');

    Object.defineProperty(broken, 'message', { get: throwing });

    expect(describeValue(broken)).toBe('[object Error]');
  });

  it('gives a fixed description when even the tag throws', () => {
    const hostile = new Proxy({}, {
      get: throwing,
      getPrototypeOf: throwing,
    });

    expect(describeValue(hostile)).toBe('[object Unknown]');
  });

  it('cuts a long description', () => {
    const description = describeValue('a'.repeat(300));

    expect(description).toHaveLength(201);
    expect(description.endsWith('…')).toBe(true);
  });
});

function throwing(): never {
  throw new Error('cannot be read');
}

function withoutPrototype(fields: object): unknown {
  return Object.setPrototypeOf(fields, null);
}
