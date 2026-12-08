import { isPending } from './settled.ts';

export type Collection<Member> = readonly Member[] | Readonly<Record<PropertyKey, Member>>;

/**
 * Checks every member of a collection against `Member`, keeping the members' own types. Unlike a constraint, it gives no member `Member` as its contextual type, so a `.then((value) => ok(value))` written inside the collection keeps its types.
 *
 * @note A member typed `unknown` passes, since it cannot be told apart from a member that is still being inferred. It is checked at runtime.
 */
export type EveryMember<Members, Member> = { readonly [Key in keyof Members]: unknown extends Members[Key] ? unknown : Members[Key] extends Member ? Members[Key] : Member };

export type MemberOf<Members> = Members extends readonly unknown[]
  ? Members[number]
  : Members[keyof Members];

/**
 * Lists the members of a tuple or a record, in order.
 *
 * @param collection - A tuple, an array or a record.
 * @returns The members: every element of an array, a hole included, and the values of the own enumerable keys of a record, its symbol keys included.
 * @throws {TypeError} When the collection is iterable but not an array, like a `Set` or a `Map`.
 * @internal
 */
export function listMembers(collection: Collection<unknown>): readonly unknown[] {
  if (Array.isArray(collection)) {
    return Array.from(collection);
  }

  if (Symbol.iterator in collection) {
    throw new TypeError('Expected an array or a record');
  }

  return recordKeys(collection).map((key) => Reflect.get(collection, key));
}

/**
 * Builds a collection of the same shape as another one, from values in member order.
 *
 * @param collection - The tuple, array or record whose shape to copy.
 * @param values - One value per member, in the order of `listMembers`.
 * @returns The values as an array for an array, or as a record with the same keys for a record.
 * @internal
 */
export function reshape(collection: Collection<unknown>, values: readonly unknown[]): unknown[] | Record<PropertyKey, unknown> {
  if (Array.isArray(collection)) {
    return [...values];
  }

  return Object.fromEntries(recordKeys(collection).map((key, index) => [
    key,
    values[index],
  ]));
}

/**
 * Builds a collection of the same shape as another one, from the values of some of its members only.
 *
 * @param collection - The tuple, array or record whose shape to copy.
 * @param values - One value per member, in the order of `listMembers`.
 * @param kept - One flag per member, in the same order: whether to keep its value.
 * @returns The kept values as an array, in member order, for an array, or as a record with the keys of the kept members for a record.
 * @internal
 */
export function reshapeKept(collection: Collection<unknown>, values: readonly unknown[], kept: readonly boolean[]): unknown[] | Record<PropertyKey, unknown> {
  if (Array.isArray(collection)) {
    return values.flatMap((value, index) => kept[index] === true
      ? [value]
      : []);
  }

  return Object.fromEntries(recordKeys(collection).flatMap((key, index) => kept[index] === true
    ? [[key, values[index]]]
    : []));
}

/**
 * Lists the own enumerable keys of a record, its symbol keys included.
 *
 * @param record - The record.
 * @returns The keys, strings first, in the order `Reflect.ownKeys` gives them.
 */
function recordKeys(record: object): PropertyKey[] {
  return Reflect.ownKeys(record).filter((key) => Object.prototype.propertyIsEnumerable.call(record, key));
}

/**
 * Combines settled members, after waiting for them when one of them is pending. The members are settled in order, and the first one that decides the outcome ends it: the members after it are neither awaited nor checked.
 *
 * @param members - The members, settled or pending.
 * @param expect - Checks one settled member, and throws or converts it when it has the wrong kind.
 * @param decides - Whether a settled member decides the outcome on its own.
 * @param combine - Builds the outcome from the settled members, up to the one that decides it.
 * @returns The combined outcome; a promise of it when a member is pending.
 * @note A pending member that rejects before the outcome is decided rejects the promise: callers that must not reject settle every member first. A rejection after that is ignored.
 * @internal
 */
export function combineMembers<Settled, Output>(
  members: readonly unknown[],
  expect: (member: unknown) => Settled,
  decides: (settled: Settled) => boolean,
  combine: (settled: readonly Settled[]) => Output,
): Output | Promise<Output> {
  if (!members.some(isPending)) {
    return combine(settleInOrder(members, expect, decides));
  }

  for (const member of members) {
    if (isPending(member)) {
      ignoreRejection(member);
    }
  }

  return awaitInOrder(members, expect, decides).then(combine);
}

/**
 * Checks settled members in order, up to the first one that decides the outcome.
 *
 * @param members - The settled members.
 * @param expect - Checks one member.
 * @param decides - Whether a checked member decides the outcome.
 * @returns The checked members, up to the one that decides the outcome.
 */
function settleInOrder<Settled>(members: readonly unknown[], expect: (member: unknown) => Settled, decides: (settled: Settled) => boolean): Settled[] {
  const settled: Settled[] = [];

  for (const member of members) {
    const checked = expect(member);

    settled.push(checked);

    if (decides(checked)) {
      break;
    }
  }

  return settled;
}

/**
 * Awaits members in order, up to the first one that decides the outcome.
 *
 * @param members - The members, settled or pending.
 * @param expect - Checks one awaited member.
 * @param decides - Whether a checked member decides the outcome.
 * @returns A promise of the checked members, up to the one that decides the outcome.
 */
async function awaitInOrder<Settled>(members: readonly unknown[], expect: (member: unknown) => Settled, decides: (settled: Settled) => boolean): Promise<Settled[]> {
  const settled: Settled[] = [];

  for (const member of members) {
    const checked = expect(await member);

    settled.push(checked);

    if (decides(checked)) {
      break;
    }
  }

  return settled;
}

/**
 * Marks the rejection of a pending member as handled, for when the outcome is decided before it settles.
 *
 * @param member - The pending member.
 */
function ignoreRejection(member: PromiseLike<unknown>): void {
  Promise.resolve(member).catch(() => undefined);
}
