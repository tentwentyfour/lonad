import {
  type AsyncOptional,
  from,
  none,
  Optional,
  some,
  type SyncOptional,
  type SyncResult,
} from 'lonad';

import type {
  Equal,
  Expect,
} from './assert.js';

interface User {
  name: string;
  nickname?: string;
}

declare function fetchUser(id: string): Promise<User>;
declare const user: User;
declare const anyValue: ReturnType<typeof JSON.parse>;

export const nickname = from(user.nickname);
export const length = nickname.map((value) => value.length);
export const lifted = some('1').map(fetchUser);
export const property = some(user).prop('nickname');
export const fallback = nickname.unwrapOr('anonymous');
export const missing = none.or(some(1));
export const required = nickname.okOr(new Error('no nickname'));
export const fromAny = some(anyValue);
export const all = Optional.all([
  some(1),
  from(user.nickname),
]);

export const first = Optional.first([
  none,
  some('x'),
]);

export const values = Optional.values([
  some(1),
  none,
]);

export const fromResult = Optional.fromResult(Optional.from('x').okOr('missing'));
export const roundTrip = Optional.fromJSON(nickname.toJSON());

/**
 * Takes either kind of Optional, as the README shows for `Optional<T>`.
 *
 * @param found - A sync or an async Optional of a user.
 * @returns The name, in an Optional of the same kind.
 */
export function nameOf(found: Optional<User>): Optional<string> {
  return found.map((value) => value.name);
}

export type OptionalChecks = [
  Expect<Equal<typeof nickname, SyncOptional<string>>>,
  Expect<Equal<typeof length, SyncOptional<number>>>,
  Expect<Equal<typeof lifted, AsyncOptional<User>>>,
  Expect<Equal<typeof property, SyncOptional<string>>>,
  Expect<Equal<typeof fallback, string>>,
  Expect<Equal<typeof missing, SyncOptional<number>>>,
  Expect<Equal<typeof required, SyncResult<string, Error>>>,
  Expect<Equal<typeof fromAny, SyncOptional<unknown>>>,
  Expect<Equal<typeof all, SyncOptional<[number, string]>>>,
  Expect<Equal<typeof first, SyncOptional<string>>>,
  Expect<Equal<typeof values, number[]>>,
  Expect<Equal<typeof fromResult, SyncOptional<string>>>,
  Expect<Equal<typeof roundTrip, SyncOptional<string>>>,
  Expect<Equal<Awaited<typeof lifted>, SyncOptional<User>>>,
];
