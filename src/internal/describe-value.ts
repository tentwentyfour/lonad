const MAX_LENGTH = 200;

/**
 * Describes a value in one line, for the message of an error that holds it.
 *
 * @param value - The value to describe.
 * @returns `name: message` for an Error, JSON for other values when they have any, else their string form, cut at 200 characters. A value that throws while it is described gives its tag, like `[object Object]`.
 * @internal
 */
export function describeValue(value: unknown): string {
  const description = describeSafely(value);

  return description.length > MAX_LENGTH
    ? `${description.slice(0, MAX_LENGTH)}…`
    : description;
}

/**
 * Describes a value, and falls back to its tag when that throws.
 *
 * @param value - The value to describe.
 * @returns The description, the tag of the value, or `[object Unknown]` when even reading the tag throws.
 */
function describeSafely(value: unknown): string {
  try {
    return value instanceof Error
      ? `${value.name}: ${value.message}`
      : toJson(value) ?? String(value);
  } catch {
    return describeTag(value);
  }
}

/**
 * Reads the tag of a value without throwing.
 *
 * @param value - The value to read the tag of.
 * @returns The tag, like `[object Object]`, or `[object Unknown]` when reading it throws.
 */
function describeTag(value: unknown): string {
  try {
    return Object.prototype.toString.call(value);
  } catch {
    return '[object Unknown]';
  }
}

/**
 * Serializes a value without throwing.
 *
 * @param value - The value to serialize.
 * @returns The JSON of the value, or `undefined` when it has none or cannot be serialized.
 */
function toJson(value: unknown): string | undefined {
  try {
    const json: unknown = JSON.stringify(value);

    return typeof json === 'string'
      ? json
      : undefined;
  } catch {
    return undefined;
  }
}
