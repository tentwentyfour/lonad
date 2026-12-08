# Migrating from 0.3 to 1.0

Lonad 1.0 is a rewrite. The ideas behind it are the same, but most names have changed, `Result` now has a type for its error, and async chains no longer need `toPromise()`. This guide goes through every change since 0.3 and shows you what to use instead.

## Before you start

- **ESM only** - Lonad 1.0 only ships ES modules and requires Node 22.12 or later. On those versions, CommonJS code can still load it with `require('lonad')`. The browser bundle has been removed, so please use a bundler instead.
- **No curried statics** - `Optional.map(fn)`, `Result.getOrElse(0)` and the other curried statics have been removed. Use an arrow function instead, for example `optionals.map((optional) => optional.map(fn))`.
- **No `new`** - You create values with `some`, `none`, `from`, `ok` and `err`, or with the same functions on `Optional` and `Result`. The classes `Some`, `None`, `Ok`, `Err` and `Defect` are still exported, but only for `instanceof` checks and types.
- **Type guards are methods** - `isOk`, `isError`, `isAborted`, `valuePresent` and `valueAbsent` used to be properties. They are now methods that narrow the type: `isOk()`, `isErr()`, `isDefect()`, `isSome()` and `isNone()`. The statics `Optional.isSome(optional)` and `Optional.isNone(optional)` become `optional.isSome()` and `optional.isNone()`. `Result.isResult` and `Optional.isOptional` are still there, and `Result.isResult` now also recognizes an `AsyncResult`.

## Result

### Variants

| 0.3 | 1.0 |
|---|---|
| `Result.Ok(value)` | `ok(value)` or `Result.ok(value)` |
| `Result.Error(error)` | `err(error)` or `Result.err(error)` |
| `Result.Aborted(error)` | There is no constructor. You get a `Defect` when a callback throws or a promise rejects. |
| `Result.Pending(promise)` | `Result.fromPromise(promise)`, or `toAsync()` on a Result that is already settled |
| `Result<T>` / `SyncResult<T>` / `AsyncResult<T>` | `Result<T, E>` / `SyncResult<T, E>` / `AsyncResult<T, E>` |

In 0.3, `Result<T>` had no type for its error. In 1.0, `Result<T, E>` has one, and if you leave it out, it defaults to `unknown`.

Just like in 0.3, `Result<T, E>` is either a `SyncResult` or an `AsyncResult`, so a function that takes a `Result` still works with both. Every method gives you back the same kind it was called on. The type guards (`isOk()`, …) are only available on a `SyncResult`, so if a sync function of yours returns a `Result`, change its return type to `SyncResult` to keep reading it without `await`. Just like in 0.3, an `Optional<T>` is always sync. It is either a `Some<T>` or `None`.

### Aborted becomes Defect

In 0.3, `Aborted` also counted as an error: `isError` was `true` for it, and `tapError` ran on it. In 1.0, a `Defect` is a separate variant. This means:

- `isErr()` returns `false` for a `Defect`. Use `isDefect()` to check for one.
- `tapErr`, `mapErr`, `recover`, `recoverIf` and `orElse` skip a `Defect`. Use `tapDefect`, `recoverDefect` or `catchDefect` instead.
- `match` requires a `defect` handler.
- `unwrap`, `unwrapErr` and `merge` throw the original cause of a `Defect`.

### abortOnError and abortOnErrorWith

`abortOnError()` and `abortOnErrorWith(error)` have been removed. They did two things at once. They replaced the error, and they turned it into an abort. Because of the abort, any recovery later in the chain skipped it, and a later `abortOnErrorWith` kept the first error.

Please do not replace them with `mapErr`. `mapErr` changes every error that reaches it, so a later `mapErr` will overwrite the error of an earlier step:

```ts
// 0.3: Response.forbidden() when the user is missing
Result.expect(user)
  .abortOnErrorWith(Response.forbidden)
  .expectMap(findCompany)
  .abortOnErrorWith(Response.notFound);

// 1.0, wrong: Response.notFound() when the user is missing
Result.fromNullable(user, () => 'missing')
  .mapErr(() => Response.forbidden())
  .flatMap(findCompany)
  .mapErr(() => Response.notFound());
```

Instead, give each step its own error, directly on the step. `fromNullable` and `filter` take a function that returns the error, just like the error functions of `try` and `fromPromise`. On an Optional, `okOr` takes the error itself, and `okOrElse` a function. `flatMap` takes a second function that replaces the error of the Result returned by its callback. That function never sees an error from an earlier step, so even a long chain keeps one line per step, and the error sits where the `abortOnErrorWith` used to be:

```ts
// 0.3
Result.expect(Parameters.get(context, 'employee'))
  .filter(isValidObjectId)
  .abortOnErrorWith(Response.badRequest)
  .expectMap(PersonRepository.getById)
  .abortOnErrorWith(Response.notFound)
  .filter(canEditTimetable)
  .abortOnErrorWith(Response.forbidden)
  .expectMap(() => Parameters.get(context, 'month'))
  .abortOnErrorWith(Response.badRequest)
  .expectMap((month) => TimetableRepository.getMonth(month))
  .abortOnErrorWith(Response.serverError)
  .reject((timetable) => timetable.locked)
  .abortOnErrorWith(Response.forbidden)
  .map(applyOperation)
  .toPromise();

// 1.0
Result.fromNullable(Parameters.get(context, 'employee'), () => Response.badRequest())
  .filter(isValidObjectId, () => Response.badRequest())
  .flatMap(PersonRepository.getById, () => Response.notFound())
  .filter(canEditTimetable, () => Response.forbidden())
  .flatMap(() => Parameters.get(context, 'month'), () => Response.badRequest())
  .flatMap((month) => TimetableRepository.getMonth(month), Response.serverError)
  .reject((timetable) => timetable.locked, () => Response.forbidden())
  .map(applyOperation);
```

The function receives the typed error of its step. This means you can tell errors apart, or let one through as it is:

```ts
.flatMap(PersonRepository.getById, (error) => error instanceof NotFound
  ? Response.notFound()
  : Response.serverError())
```

Be careful with `filter` and `reject` though. Their error function is called with the rejected value, not with an error. So write `() => Response.badRequest()` there, and not `Response.badRequest`, otherwise the value is passed as the argument.

With this in place, recovering is safe again. `recover`, `recoverIf` and `orElse` only see the errors that are still in `E`, and `recoverIf(guard, fn)` only takes the ones its guard accepts.

### Creating a Result

| 0.3 | 1.0 | What changed |
|---|---|---|
| `Result.expect(value)` | `Result.fromNullable(value, () => error)` | For `null` and `undefined` you now get an `Err` with your own error, instead of an `Err` with `undefined`. As before, an Optional is unwrapped and a promise makes the Result async. If you pass a Result, it is now treated as a value, and no longer returned as it is. |
| `Result.try(fn)` | `Result.try(fn, onThrow?)` | A throw gives you a `Defect`, or an `Err` with the return value of `onThrow`. The return value of `fn` becomes an `Ok`, including `null` and `undefined`. A Result returned by `fn` is used as it is; an Optional is kept as the value, so chain a `flatMap` if `None` has to become an `Err`. |
| `Result.tryAsync(fn)` | `Result.try(fn).toAsync()` | `Result.try` already becomes async when `fn` returns a promise. |
| `Result.fromPromise(promise)` | `Result.fromPromise(promise, onReject?)` | A rejection now gives you a `Defect` instead of an `Err`, unless you pass `onReject`. |
| `Result.when(condition, value, error)` | `condition ? ok(value) : err(error)` | Removed. |

### Methods

| 0.3 | 1.0 | What changed |
|---|---|---|
| `map`, `transform` | `map` | The `transform` alias has been removed. If the callback returns a Result, that Result replaces the one you called `map` on, so `map` and `flatMap` give you the same for it. |
| `flatMap` | `flatMap(fn, mapError?)` | The callback must return a Result (or an Optional, one of their async versions, or a promise of one). If your callback returned a plain value, use `map` instead, or `flatMap((value) => Result.fromNullable(fn(value), () => error))` if `null` has to become an `Err`. The optional `mapError` replaces the error of the Result returned by the callback, and only that error. |
| `expectMap(fn)` | `flatMap((value) => Result.fromNullable(fn(value), () => error))` | Removed. |
| `mapError`, `tapError` | `mapErr`, `tapErr` | The callback now receives the typed error. |
| `tap` | `tap` | If the callback returns an `Err` or a `Defect`, the chain continues with it, and a failed side effect is no longer lost. Check your `tap` calls whose callback returns a Result: an `Err` returned there now stops the chain. |
| `recover(fn)` | `recover(fn)` | Skips a `Defect`. |
| `recoverWhen(predicate, fn)` | `recoverIf(predicate, fn)` | If the predicate is a type guard, the recovered errors are removed from `E`. |
| `filter(predicate)` | `filter(predicate, (value) => error)` | The error is now required. If the predicate is a type guard, `T` is narrowed. |
| `reject(predicate)` | `reject(predicate, (value) => error)` | The error is now required, just like for `filter`. If the predicate is a type guard, its type is removed from `T`. |
| `satisfies(predicate)` | `isOkAnd(predicate)` | |
| `valueEquals(value)` | `isOkAnd((found) => found === value)` | Removed. |
| `get()` | `unwrap()` | Throws an `UnwrapError` for an `Err`, with the error as its `cause`. |
| `getOrElse(fallback)` | `unwrapOr(fallback)`, `unwrapOrElse(fn)` | |
| `merge()` | `merge()` | Throws for a `Defect`. |
| `property(key)` | `map((value) => value[key])` | Removed. |
| `expectProperty(key)` | `flatMap((value) => Result.fromNullable(value[key], () => error))` | Removed. |
| `replace(value)` | `map(() => value)` | Removed. |
| `match({ Ok, Error, Aborted })` | `match({ ok, err, defect })` | The keys are now lower-case, and all three handlers are required. |
| `asynchronous()` | `toAsync()` | |
| `toPromise()` | `await result`, then `unwrap()`, or `await result.unwrap()` | `await` gives you the `SyncResult`, which never rejects. `toPromise()` used to resolve to the value, and reject for an error. |
| `toOptional()` | `Optional.fromResult(result)` | |
| `isOk`, `isError`, `isAborted`, `isPending` | `isOk()`, `isErr()`, `isDefect()` | `isPending` has been removed, since async is now a type of its own: `AsyncResult`. |

New in 1.0 are `and`, `zip`, `orElse`, `isErrAnd`, `unwrapErr`, `tapDefect`, `recoverDefect`, `catchDefect`, `toJSON`, `Result.fromJSON`, `Result.all`, `Result.any`, `Result.validate`, `Result.partition` and iteration.

### Async results

```ts
// 0.3
const name = await Result.expect(fetchUser(id))
  .map((user) => user.name)
  .toPromise(); // throws for an Error

// 1.0
const name = await Result.fromPromise(fetchUser(id))
  .map((user) => user.name)
  .unwrapOr('anonymous'); // never rejects
```

An `AsyncResult` will never reject. If a callback throws or rejects, you get a `Defect` instead. So wherever your 0.3 code caught the rejection of `toPromise()`, your 1.0 code reads the `Result` with `match`, `unwrapOr` or the type guards.

Watch out if your code inspects the rejection: `await result.unwrap()` does not behave like `toPromise()` there. `toPromise()` rejected with the error itself, while `unwrap()` rejects with an `UnwrapError` that holds the error as its `cause`. A check like `error instanceof Response` on the rejection will therefore no longer match. Read the Result instead:

```ts
// 0.3
try {
  send(context, await chain.toPromise());
} catch (error) {
  if (error instanceof Response) {
    sendResponse(context, error);
  }
}

// 1.0
(await chain).match({
  ok: (value) => send(context, value),
  err: (error) => sendResponse(context, error),
  defect: (cause) => sendServerError(context, cause),
});
```

In tests, `await chain.toPromise().catch((error) => error)` becomes `(await chain).unwrapErr()`.

## Optional

### Creating an Optional

| 0.3 | 1.0 | What changed |
|---|---|---|
| `Optional.Some(value)`, `new Some(value)` | `some(value)` or `Optional.some(value)` | `some(undefined)` gives you `None`, and `some(null)` a `Some` holding `null`. |
| `Optional.None()`, `new None()` | `none` or `Optional.none` | `none` is now a frozen value, not a function. |
| `Optional.fromNullable(value)` | `from(value)` or `Optional.from(value)` | Only `undefined` gives you `None`; `null` is now kept as a value. If you pass an Optional, it is returned as it is. A promise throws a `TypeError` and has to be awaited first. |
| `Optional.when(truthy, value)` | `Optional.when(condition, value)` or `Optional.when(condition, () => value)` | `condition` must be a `boolean`, so write `Boolean(value)` if you want a truthy check. If you pass a function, it is only called when the condition is `true`. Just like with `from`, `undefined` becomes `None`. |
| `Optional.first(optionals)`, `Optional.all(optionals)` | `Optional.first`, `Optional.all` | `all` now also takes a record. A promise member throws a `TypeError`. |
| `Optional.fromParsedJson(json)` | `Optional.fromJSON(json)` | Throws a `TypeError` for an invalid object. |

### Missing values

In 0.3, `null` and `undefined` were both missing. In 1.0, only `undefined` is: wherever a value enters an Optional (`some`, `from`, `Optional.when`, a `map` callback, `prop`), `undefined` gives you `None`, and `null` is kept as a value.

So please go through every place where `null` used to mean missing, for example a field of a JSON response, and turn it into `undefined` first: `from(response.deletedAt ?? undefined)`. Since `map` now drops `undefined` just like `nullableMap` did, `nullableMap` and `nullableProperty` are simply `map` and `prop`.

### Methods

| 0.3 | 1.0 | What changed |
|---|---|---|
| `map`, `transform` | `map` | If the callback returns `undefined`, you get `None`, but `null` is kept. A returned Optional replaces the one you called `map` on. Returning a promise throws a `TypeError`. In 0.3 it returned a `Some` holding the promise. |
| `nullableMap` | `map` | `null` is kept as a value. |
| `flatMap` | `flatMap` | The callback must return an Optional or a Result. If your callback returned a plain value, use `map` instead. |
| `property(key)`, `nullableProperty(key)` | `prop(key)` | An `undefined` property gives you `None`, and `null` is kept as a value. |
| `optionalProperty(key)` | `prop(key).unwrapOr(undefined)` | |
| `or(optional)` | `or(optional)` | |
| `or(() => optional)` | `orElse(() => optional)` | `or` no longer takes a function. |
| `recover(fn)` | `orElse(() => some(fn()))` | Removed. |
| `filter`, `tap` | `filter`, `tap` | If the predicate of `filter` is a type guard, `T` is narrowed. |
| `reject(predicate)` | `reject(predicate)` | If the predicate is a type guard, its type is removed from `T`. |
| `satisfies(predicate)` | `isSomeAnd(predicate)` | |
| `valueEquals(value)` | `isSomeAnd((found) => found === value)` | Removed. |
| `replace(value)` | `map(() => value)` | Removed. |
| `get(message?)` | `unwrap(message?)` | Throws an `UnwrapError`. |
| `getOrElse(fallback)` | `unwrapOr(fallback)`, `unwrapOrElse(fn)` | |
| `match({ Some, None })` | `match({ some, none })` | The keys are now lower-case, and both handlers are required. |
| `valuePresent`, `valueAbsent` | `isSome()`, `isNone()` | These are now methods, not properties. |

New in 1.0 are `okOr`, `okOrElse`, `and`, `zip`, `xor`, `toNullable`, `toUndefined`, `toJSON`, `Optional.fromResult`, `Optional.values` and iteration.

### Throwing callbacks

Just like in 0.3, an Optional does not catch a callback that throws. If a throw has to become a `Defect`, convert the Optional to a Result with `okOr` or `okOrElse` and continue from there.

### Promises

Just like in 0.3, an Optional is always sync. The difference is how promises are handled. In 0.3, `some(id).map(async (found) => load(found))` returned a `Some` holding the promise. In 1.0 this throws a `TypeError`, just like passing a promise to `from` or `Optional.when`. An `async` callback throws even if the Optional is `None`. Most of these cases are already caught by TypeScript.

To fix this, `await` the promise before passing it to the Optional, or convert the Optional to a Result using `okOr` and run the async step there:

```ts
const profile = from(await fetchProfile(id));
const city = from(user.address).okOr(new MissingAddress()).map(async (address) => lookupCity(address));
```

The same applies to `tap`. In 0.3, `optional.tap(async (value) => notify(value))` returned the Optional right away and let the promise run in the background. In 1.0, the `async` callback throws a `TypeError`. If the work has to run in the background, start it in a regular function and handle the rejection there:

```ts
optional.tap((value) => {
  void notify(value).catch((error) => logger.error(error));
});
```

## Result and Optional together

Just like in 0.3, a Result method that takes another Result also accepts an Optional, so `ok(id).flatMap((found) => from(cache.get(found)))` works. A `None` now becomes an `Err` with a `NoneError` instead of an `Err` with `undefined`, which means you can recover it with `recoverIf(isNoneError, fn)`.

Optional methods accept Results in the same way. An `Ok` becomes a `Some` and an `Err` becomes `None`. A `Defect` throws its cause, since an Optional does not catch errors. An `AsyncResult` throws a `TypeError` and has to be awaited first.

## TypeScript

Lonad 1.0 is built with TypeScript 7.1. The types now follow the whole chain, so most annotations you needed in 0.3 (`Result<any>`, explicit generics on `expect`) can be removed.

If your code relied on `any` from lonad's types, you might now see type errors where the types do not match. These are real mismatches that were hidden before.

A value typed `any` becomes `unknown` once it is inside a Result or an Optional. For example, `Result.try(() => JSON.parse(text))` is typed as `SyncResult<unknown, never>`, so you have to narrow or validate the value before you can read it.
