import { isObjectLike } from './is-object-like.ts';

/**
 * An `Error` as a plain object: what `toJSON` keeps of an `Error` without a `toJSON` method of its own, held by an `Err` or a `Defect`.
 *
 * @note The class, the `cause` and custom properties are lost.
 */
export interface ErrorJSON {
  name: string;
  message: string;
  stack: string | undefined;
}

/**
 * Checks whether a value is an `Error` that `JSON.stringify` would turn into `{}`: one without a `toJSON` method of its own.
 *
 * @param value - The error of an `Err` or the cause of a `Defect`.
 * @returns `true` for an `Error` without a `toJSON` method, which `serializeError` has to convert.
 * @internal
 */
export function needsSerializing(value: unknown): value is Error {
  return value instanceof Error
    && typeof Reflect.get(value, 'toJSON') !== 'function';
}

/**
 * Converts an `Error` to a plain object that survives `JSON.stringify`.
 *
 * @param error - The error.
 * @returns Its name, message and stack.
 * @note Everything else is lost: the class, the `cause` and custom properties.
 * @internal
 */
export function serializeError(error: Error): ErrorJSON {
  return {
    name: error.name,
    message: error.message,
    stack: error.stack,
  };
}

/**
 * Rebuilds an `Error` from what `serializeError` returned.
 *
 * @param json - The parsed name, message and stack.
 * @returns An `Error` with the same name, message and stack; the value as it is when it has no string message.
 * @internal
 */
export function deserializeError(json: unknown): unknown {
  if (!isObjectLike(json) || !('message' in json) || typeof json.message !== 'string') {
    return json;
  }

  const error = new Error(json.message);

  if ('name' in json && typeof json.name === 'string') {
    error.name = json.name;
  }

  if ('stack' in json && typeof json.stack === 'string') {
    error.stack = json.stack;
  }

  return error;
}
