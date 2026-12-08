import {
  type AsyncResult,
  Defect,
  err,
  type ErrOf,
  type NoneError,
  ok,
  type OkOf,
  Optional,
  Result,
  type ResultPartition,
  type SyncResult,
} from 'lonad';

import type {
  Equal,
  Expect,
} from './assert.js';

class NotFound extends Error {
  readonly code = 'NOT_FOUND';
}

class Timeout extends Error {
  readonly code = 'TIMEOUT';
}

interface User {
  name: string;
}

declare function fetchUser(id: string): Promise<User>;
declare function findUser(id: string): AsyncResult<User, NotFound | Timeout>;
declare function parseId(input: string): SyncResult<string, 'invalid id'>;
declare function readConfig(): ReturnType<typeof JSON.parse>;
declare const anyValue: ReturnType<typeof JSON.parse>;
declare const nickname: string | undefined;

export const parsed = Result.try(readConfig);
export const typed = Result.try(readConfig, () => 'malformed');
export const lifted = ok('1').map(fetchUser);
export const accumulated = parseId('1').flatMap(findUser);
export const recovered = accumulated.recoverIf((error): error is NotFound => error instanceof NotFound, () => ({ name: 'guest' }));
export const named = ok<number | string>(1).filter((value): value is number => typeof value === 'number', () => 'not a number');
export const fromPromise = Result.fromPromise(fetchUser('1'), () => new Timeout());
export const fromNullable = Result.fromNullable(nickname, () => new NotFound());
export const fromAny = ok(anyValue);
export const unwrapped = lifted.unwrapOr(undefined);
export const matched = parseId('1').match({
  ok: (id) => id.length,
  err: (error) => error,
  defect: () => false,
});

export const all = Result.all({
  id: parseId('1'),
  user: findUser('1'),
});

export const any = Result.any([
  parseId('1'),
  err(new Timeout()),
]);

export const validate = Result.validate({
  id: parseId('1'),
  count: ok(1),
});

export const partition = Result.partition([
  parseId('1'),
  parseId('2'),
]);

export const roundTrip = Result.fromJSON(parseId('1').toJSON());
export const fromOptional = ok(1).flatMap(() => Optional.from<string | undefined>('x'));

/**
 * Takes either kind of Result, as the README shows for `Result<T, E>`.
 *
 * @param user - A sync or an async Result of a user.
 * @returns The name, in a Result of the same kind.
 */
export function nameOf<E>(user: Result<User, E>): Result<string, E> {
  return user.map((found) => found.name);
}

/**
 * Narrows a settled Result to its variants.
 *
 * @param result - The settled Result.
 * @returns The value, the error, or the cause.
 */
export function readVariant(result: SyncResult<number, 'failed'>): unknown {
  if (result.isOk()) {
    return result.value;
  }

  if (result.isErr()) {
    return result.error;
  }

  return result instanceof Defect
    ? result.cause
    : undefined;
}

export type ResultChecks = [
  Expect<Equal<typeof parsed, SyncResult<unknown, never>>>,
  Expect<Equal<typeof typed, SyncResult<unknown, 'malformed'>>>,
  Expect<Equal<typeof lifted, AsyncResult<User, never>>>,
  Expect<Equal<typeof accumulated, AsyncResult<User, 'invalid id' | NotFound | Timeout>>>,
  Expect<Equal<typeof recovered, AsyncResult<User | { name: string }, 'invalid id' | Timeout>>>,
  Expect<Equal<typeof named, SyncResult<number, 'not a number'>>>,
  Expect<Equal<typeof fromPromise, AsyncResult<User, Timeout>>>,
  Expect<Equal<typeof fromNullable, SyncResult<string, NotFound>>>,
  Expect<Equal<typeof fromAny, SyncResult<unknown, never>>>,
  Expect<Equal<typeof unwrapped, Promise<User | undefined>>>,
  Expect<Equal<typeof matched, number | 'invalid id' | false>>,
  Expect<Equal<typeof all, AsyncResult<{ id: string; user: User }, 'invalid id' | NotFound | Timeout>>>,
  Expect<Equal<typeof any, SyncResult<string, ['invalid id', Timeout]>>>,
  Expect<Equal<typeof validate, SyncResult<{ id: string; count: number }, { id?: 'invalid id' }>>>,
  Expect<Equal<typeof partition, ResultPartition<string, 'invalid id'>>>,
  Expect<Equal<typeof roundTrip, SyncResult<string, 'invalid id'>>>,
  Expect<Equal<typeof fromOptional, SyncResult<string, NoneError>>>,
  Expect<Equal<OkOf<typeof accumulated>, User>>,
  Expect<Equal<ErrOf<typeof accumulated>, 'invalid id' | NotFound | Timeout>>,
  Expect<Equal<Awaited<typeof lifted>, SyncResult<User, never>>>,
];
