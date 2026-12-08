import {
  describe,
  expectTypeOf,
  it,
} from 'vitest';

import type {
  AnyGuardOnly,
  AnyOnly,
  AnyToUnknown,
  AsyncOnly,
  CollectionMode,
  ErrorLiteral,
  Guarded,
  HasPromiseLike,
  IfAny,
  IsAny,
  IsAsync,
  LiftMode,
  LiteralReturn,
  Matched,
  ModeValue,
  PlainCollectionMode,
} from '#lonad/internal/type-utils';

interface Thenable {
  then: PromiseLike<number>['then'];
}

describe('IsAny', () => {
  it('is true for any', () => {
    expectTypeOf<IsAny<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<true>();
  });

  it('is false for unknown, never and plain types', () => {
    expectTypeOf<IsAny<unknown>>().toEqualTypeOf<false>();
    expectTypeOf<IsAny<never>>().toEqualTypeOf<false>();
    expectTypeOf<IsAny<number>>().toEqualTypeOf<false>();
    expectTypeOf<IsAny<Promise<number>>>().toEqualTypeOf<false>();
  });
});

describe('AnyToUnknown', () => {
  it('turns any into unknown', () => {
    expectTypeOf<AnyToUnknown<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
  });

  it('keeps every other type', () => {
    expectTypeOf<AnyToUnknown<number>>().toEqualTypeOf<number>();
    expectTypeOf<AnyToUnknown<unknown>>().toEqualTypeOf<unknown>();
    expectTypeOf<AnyToUnknown<never>>().toEqualTypeOf<never>();
    expectTypeOf<AnyToUnknown<string | undefined>>().toEqualTypeOf<string | undefined>();
  });
});

describe('HasPromiseLike', () => {
  it('is true for a Promise, a PromiseLike and a union with a Promise', () => {
    expectTypeOf<HasPromiseLike<Promise<number>>>().toEqualTypeOf<true>();
    expectTypeOf<HasPromiseLike<PromiseLike<number>>>().toEqualTypeOf<true>();
    expectTypeOf<HasPromiseLike<number | Promise<string>>>().toEqualTypeOf<true>();
    expectTypeOf<HasPromiseLike<Thenable>>().toEqualTypeOf<true>();
  });

  it('is false for plain types, unknown and never', () => {
    expectTypeOf<HasPromiseLike<number>>().toEqualTypeOf<false>();
    expectTypeOf<HasPromiseLike<unknown>>().toEqualTypeOf<false>();
    expectTypeOf<HasPromiseLike<never>>().toEqualTypeOf<false>();
  });

  it('is true for any', () => {
    expectTypeOf<HasPromiseLike<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<true>();
  });
});

describe('IsAsync', () => {
  it('is false for any', () => {
    expectTypeOf<IsAsync<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<false>();
  });

  it('is false for unknown, never and plain types', () => {
    expectTypeOf<IsAsync<unknown>>().toEqualTypeOf<false>();
    expectTypeOf<IsAsync<never>>().toEqualTypeOf<false>();
    expectTypeOf<IsAsync<number>>().toEqualTypeOf<false>();
    expectTypeOf<IsAsync<undefined>>().toEqualTypeOf<false>();
  });

  it('is true for a Promise, a PromiseLike and a union with a Promise', () => {
    expectTypeOf<IsAsync<Promise<number>>>().toEqualTypeOf<true>();
    expectTypeOf<IsAsync<PromiseLike<number>>>().toEqualTypeOf<true>();
    expectTypeOf<IsAsync<number | Promise<string>>>().toEqualTypeOf<true>();
    expectTypeOf<IsAsync<Thenable>>().toEqualTypeOf<true>();
  });
});

describe('IfAny', () => {
  it('gives the type for any', () => {
    expectTypeOf<IfAny<ReturnType<typeof JSON.parse>, string>>().toEqualTypeOf<string>();
  });

  it('is never for every other type', () => {
    expectTypeOf<IfAny<unknown, string>>().toEqualTypeOf<never>();
    expectTypeOf<IfAny<number, string>>().toEqualTypeOf<never>();
  });
});

describe('AnyOnly', () => {
  it('is unknown for any', () => {
    expectTypeOf<AnyOnly<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
  });

  it('is never for every other type', () => {
    expectTypeOf<AnyOnly<unknown>>().toEqualTypeOf<never>();
    expectTypeOf<AnyOnly<number>>().toEqualTypeOf<never>();
    expectTypeOf<AnyOnly<Promise<number>>>().toEqualTypeOf<never>();
  });
});

describe('AsyncOnly', () => {
  it('is unknown for a Promise, a PromiseLike and a union with a Promise', () => {
    expectTypeOf<AsyncOnly<Promise<number>>>().toEqualTypeOf<unknown>();
    expectTypeOf<AsyncOnly<Thenable>>().toEqualTypeOf<unknown>();
    expectTypeOf<AsyncOnly<number | Promise<string>>>().toEqualTypeOf<unknown>();
  });

  it('is never for plain types, any, unknown and never', () => {
    expectTypeOf<AsyncOnly<number>>().toEqualTypeOf<never>();
    expectTypeOf<AsyncOnly<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<never>();
    expectTypeOf<AsyncOnly<unknown>>().toEqualTypeOf<never>();
    expectTypeOf<AsyncOnly<never>>().toEqualTypeOf<never>();
  });
});

describe('LiftMode', () => {
  it('keeps the receiver for a plain return type', () => {
    expectTypeOf<LiftMode<number>>().toEqualTypeOf<undefined>();
    expectTypeOf<LiftMode<number, Thenable>>().toEqualTypeOf<Thenable>();
  });

  it('gives a promise-like for a promise-like return type', () => {
    expectTypeOf<LiftMode<Promise<number>>>().toEqualTypeOf<PromiseLike<unknown>>();
    expectTypeOf<LiftMode<PromiseLike<number>>>().toEqualTypeOf<PromiseLike<unknown>>();
    expectTypeOf<LiftMode<Thenable>>().toEqualTypeOf<PromiseLike<unknown>>();
  });

  it('gives the receiver or a promise-like for a union with a promise', () => {
    expectTypeOf<LiftMode<number | Promise<string>>>().toEqualTypeOf<undefined | PromiseLike<unknown>>();
    expectTypeOf<LiftMode<number | Promise<string>, Thenable>>().toEqualTypeOf<Thenable | PromiseLike<unknown>>();
  });

  it('keeps the receiver for any, unknown and never', () => {
    expectTypeOf<LiftMode<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<undefined>();
    expectTypeOf<LiftMode<unknown>>().toEqualTypeOf<undefined>();
    expectTypeOf<LiftMode<never>>().toEqualTypeOf<undefined>();
  });
});

describe('CollectionMode', () => {
  it('gives a promise-like when any member is a promise', () => {
    expectTypeOf<CollectionMode<number | Promise<string>>>().toEqualTypeOf<PromiseLike<unknown>>();
  });

  it('gives undefined when no member is a promise', () => {
    expectTypeOf<CollectionMode<number>>().toEqualTypeOf<undefined>();
  });
});

describe('PlainCollectionMode', () => {
  it('gives undefined when no member is a promise', () => {
    expectTypeOf<PlainCollectionMode<readonly number[]>>().toEqualTypeOf<undefined>();
    expectTypeOf<PlainCollectionMode<[number, string]>>().toEqualTypeOf<undefined>();
  });

  it('gives a promise-like when a tuple member is a promise', () => {
    expectTypeOf<PlainCollectionMode<[number, Promise<string>]>>().toEqualTypeOf<PromiseLike<unknown>>();
  });

  it('gives undefined or a promise-like when a tuple member might be a promise', () => {
    expectTypeOf<PlainCollectionMode<[number, number | Promise<string>]>>().toEqualTypeOf<undefined | PromiseLike<unknown>>();
  });

  it('gives undefined or a promise-like for an array that might hold promises', () => {
    expectTypeOf<PlainCollectionMode<readonly Promise<number>[]>>().toEqualTypeOf<undefined | PromiseLike<unknown>>();
    expectTypeOf<PlainCollectionMode<readonly (number | Promise<number>)[]>>().toEqualTypeOf<undefined | PromiseLike<unknown>>();
  });
});

describe('AnyGuardOnly', () => {
  it('is unknown for any and an array of any', () => {
    expectTypeOf<AnyGuardOnly<ReturnType<typeof JSON.parse>>>().toEqualTypeOf<unknown>();
    expectTypeOf<AnyGuardOnly<ReturnType<typeof JSON.parse>[]>>().toEqualTypeOf<unknown>();
  });

  it('is never for other types', () => {
    expectTypeOf<AnyGuardOnly<string>>().toEqualTypeOf<never>();
    expectTypeOf<AnyGuardOnly<string[]>>().toEqualTypeOf<never>();
  });
});

describe('Guarded', () => {
  it('keeps a guarded type without any', () => {
    expectTypeOf<Guarded<string | number, string>>().toEqualTypeOf<string>();
  });

  it('gives the value type for a guard to any', () => {
    expectTypeOf<Guarded<string | number, ReturnType<typeof JSON.parse>>>().toEqualTypeOf<string | number>();
  });

  it('gives the arrays of the value type for a guard to an array of any', () => {
    expectTypeOf<Guarded<string | string[], ReturnType<typeof JSON.parse>[]>>().toEqualTypeOf<string[]>();
  });

  it('gives an array of unknown when the value type has no array', () => {
    expectTypeOf<Guarded<unknown, ReturnType<typeof JSON.parse>[]>>().toEqualTypeOf<unknown[]>();
    expectTypeOf<Guarded<unknown, readonly ReturnType<typeof JSON.parse>[]>>().toEqualTypeOf<readonly unknown[]>();
  });
});

describe('LiteralReturn', () => {
  it('accepts every type, so that a literal return is kept', () => {
    expectTypeOf<'active'>().toExtend<LiteralReturn>();
    expectTypeOf<{ items: number[] }>().toExtend<LiteralReturn>();
    expectTypeOf<undefined>().toExtend<LiteralReturn>();
  });
});

describe('ErrorLiteral', () => {
  it('accepts every type, and mutable arrays, so that an array error is not made readonly', () => {
    expectTypeOf<'not found'>().toExtend<ErrorLiteral>();
    expectTypeOf<['a', 'b']>().toExtend<ErrorLiteral>();
    expectTypeOf<{ readonly code: 'NOT_FOUND' }>().toExtend<ErrorLiteral>();
    expectTypeOf<unknown>().toExtend<ErrorLiteral>();
  });
});

describe('Matched', () => {
  it('is not satisfied by a plain object, so a false result keeps the variant', () => {
    expectTypeOf<{ kind: 'ok' }>().not.toExtend<Matched>();
  });
});

describe('ModeValue', () => {
  it('keeps the value on a receiver that is not a promise', () => {
    expectTypeOf<ModeValue<number, unknown>>().toEqualTypeOf<number>();
    expectTypeOf<ModeValue<Promise<number>, string>>().toEqualTypeOf<Promise<number>>();
  });

  it('gives a promise of the awaited value on a promise-like receiver', () => {
    expectTypeOf<ModeValue<number, Thenable>>().toEqualTypeOf<Promise<number>>();
    expectTypeOf<ModeValue<number | Promise<string>, Thenable>>().toEqualTypeOf<Promise<number | string>>();
  });

  it('gives either on a union of receivers', () => {
    expectTypeOf<ModeValue<number, string | Thenable>>().toEqualTypeOf<number | Promise<number>>();
  });
});
