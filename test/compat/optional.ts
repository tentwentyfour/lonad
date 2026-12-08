import {
  from,
  none,
  Optional,
  type PromiseInOptional,
  some,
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
export const awaited = from(await fetchUser('1'));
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
 * Takes an Optional, as the README shows for `Optional<T>`.
 *
 * @param found - An Optional of a user.
 * @returns An Optional of the name.
 */
export function nameOf(found: Optional<User>): Optional<string> {
  return found.map((value) => value.name);
}

export type OptionalChecks = [
  Expect<Equal<typeof nickname, Optional<string>>>,
  Expect<Equal<typeof length, Optional<number>>>,
  Expect<Equal<typeof lifted, PromiseInOptional>>,
  Expect<Equal<typeof awaited, Optional<User>>>,
  Expect<Equal<typeof property, Optional<string>>>,
  Expect<Equal<typeof fallback, string>>,
  Expect<Equal<typeof missing, Optional<number>>>,
  Expect<Equal<typeof required, SyncResult<string, Error>>>,
  Expect<Equal<typeof fromAny, Optional<unknown>>>,
  Expect<Equal<typeof all, Optional<[number, string]>>>,
  Expect<Equal<typeof first, Optional<string>>>,
  Expect<Equal<typeof values, number[]>>,
  Expect<Equal<typeof fromResult, Optional<string>>>,
  Expect<Equal<typeof roundTrip, Optional<string>>>,
];
