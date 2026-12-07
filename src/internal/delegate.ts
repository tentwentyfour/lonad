type Method = (...parameters: unknown[]) => unknown;
type Settle = (produced: PromiseLike<unknown>) => unknown;

/**
 * Installs one delegate per method name on the prototype of a pending class. A delegate waits for the settled value, calls the same method on it, and settles what it returns.
 *
 * @param prototype - The prototype of the pending class, whose instances are promise-likes of settled values.
 * @param names - The names of the methods to delegate.
 * @param settle - Wraps the promise of what the settled method returned, for example into a pending class again.
 * @note This is why the async types have no code of their own: every method is implemented once, on the settled classes, and the pending classes forward to it.
 * @internal
 */
export function installDelegates(prototype: object, names: readonly string[], settle: Settle): void {
  for (const name of names) {
    Object.defineProperty(prototype, name, {
      value: buildDelegate(name, settle),
    });
  }
}

/**
 * Settles the outcome of a delegated terminal method as a promise.
 *
 * @param produced - A promise-like of what the terminal method returned.
 * @returns A promise of the same outcome.
 * @internal
 */
export function toPromise(produced: PromiseLike<unknown>): Promise<unknown> {
  return Promise.resolve(produced);
}

/**
 * Builds the delegate of one method.
 *
 * @param name - The name of the method.
 * @param settle - Wraps the promise of what the settled method returned.
 * @returns A function to install on the prototype of a pending class.
 */
function buildDelegate<Name extends string>(name: Name, settle: Settle): (this: PromiseLike<Record<Name, Method>>, ...parameters: unknown[]) => unknown {
  return function delegate(this: PromiseLike<Record<Name, Method>>, ...parameters: unknown[]): unknown {
    return settle(this.then((settled) => settled[name](...parameters)));
  };
}
