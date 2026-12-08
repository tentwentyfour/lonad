import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type {
  AsyncResult,
  None,
  Some,
  SyncResult,
} from '#lonad/index';
import {
  Optional,
  Result,
} from '#lonad/index';
import type * as optionalStatics from '#lonad/optional/optional';
import type { Optional as OptionalUnion } from '#lonad/optional/optional-core';
import type * as resultStatics from '#lonad/result/result';
import type {
  Result as ResultUnion,
  SyncResult as SyncResultUnion,
} from '#lonad/result/result-core';

describe('Result', () => {
  it('is the Result union as a type', () => {
    expectTypeOf<Result<number, string>>().toEqualTypeOf<ResultUnion<number, string>>();
  });

  it('defaults its error type to unknown', () => {
    expectTypeOf<Result<number>>().toEqualTypeOf<ResultUnion<number>>();
  });

  it('is a SyncResult or an AsyncResult', () => {
    expectTypeOf<Result<number, string>>().toEqualTypeOf<SyncResult<number, string> | AsyncResult<number, string>>();
  });

  it('is the module of the Result statics as a value', () => {
    expectTypeOf(Result).toEqualTypeOf<typeof resultStatics>();
  });
});

describe('Optional', () => {
  it('is the Optional union as a type', () => {
    expectTypeOf<Optional<number>>().toEqualTypeOf<OptionalUnion<number>>();
  });

  it('is a Some or None', () => {
    expectTypeOf<Optional<number>>().toEqualTypeOf<Some<number> | None>();
  });

  it('is the module of the Optional statics as a value', () => {
    expectTypeOf(Optional).toEqualTypeOf<typeof optionalStatics>();
  });
});

describe('SyncResult', () => {
  it('is the sync Result union', () => {
    expectTypeOf<SyncResult<number, string>>().toEqualTypeOf<SyncResultUnion<number, string>>();
  });
});

