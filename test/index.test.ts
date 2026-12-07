import {
  describe,
  expect,
  it,
} from 'vitest';

import * as lonad from '#lonad/index';
import * as optionalStatics from '#lonad/optional/optional';
import * as resultStatics from '#lonad/result/result';

describe('index', () => {
  it.each([
    'isNoneError',
    'NoneError',
    'UnwrapError',
    'Optional',
    'from',
    'none',
    'None',
    'some',
    'Some',
    'Result',
    'Defect',
    'err',
    'Err',
    'ok',
    'Ok',
  ])('exports %s', (name) => {
    expect(Reflect.get(lonad, name)).toBeDefined();
  });

  it.each([
    'when',
    'all',
    'first',
    'values',
    'fromJSON',
  ])('exposes Optional.%s', (name) => {
    expect(Reflect.get(lonad.Optional, name)).toBeTypeOf('function');
  });

  it('exposes the Result statics as an unchangeable module namespace', () => {
    expect(lonad.Result).toBe(resultStatics);
    expect(Reflect.set(lonad.Result, 'ok', undefined)).toBe(false);
  });

  it('exposes the Optional statics as an unchangeable module namespace', () => {
    expect(lonad.Optional).toBe(optionalStatics);
    expect(Reflect.set(lonad.Optional, 'some', undefined)).toBe(false);
  });
});
