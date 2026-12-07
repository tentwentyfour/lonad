import { isPending } from './settled.ts';

export type Collection<Member> = readonly Member[] | Readonly<Record<string, Member>>;

export type MemberOf<Members> = Members extends readonly unknown[]
  ? Members[number]
  : Members[keyof Members];

/**
 * Lists the members of a tuple or a record, in order.
 *
 * @param collection - A tuple, an array or a record.
 * @returns The members: the elements of an array, the values of a record.
 * @internal
 */
export function listMembers(collection: Collection<unknown>): readonly unknown[] {
  return Object.values(collection);
}

/**
 * Builds a collection of the same shape as another one, from values in member order.
 *
 * @param collection - The tuple, array or record whose shape to copy.
 * @param values - One value per member, in the order of `listMembers`.
 * @returns The values as an array for an array, or as a record with the same keys for a record.
 * @internal
 */
export function reshape(collection: Collection<unknown>, values: readonly unknown[]): unknown[] | Record<string, unknown> {
  if (Array.isArray(collection)) {
    return [...values];
  }

  const keys = Object.keys(collection);

  return Object.fromEntries(keys.map((key, index) => [
    key,
    values[index],
  ]));
}

/**
 * Combines settled members, after waiting for them when one of them is pending.
 *
 * @param members - The members, settled or pending.
 * @param expect - Checks one settled member, and throws or converts it when it has the wrong kind.
 * @param combine - Builds the outcome from the settled members.
 * @returns The combined outcome; a promise of it when a member is pending.
 * @note A pending member that rejects rejects the promise: callers that must not reject settle every member first.
 * @internal
 */
export function combineMembers<Settled, Output>(
  members: readonly unknown[],
  expect: (member: unknown) => Settled,
  combine: (settled: readonly Settled[]) => Output,
): Output | Promise<Output> {
  if (!members.some(isPending)) {
    return combine(members.map(expect));
  }

  return Promise
    .all(members)
    .then((resolved) => combine(resolved.map(expect)));
}
