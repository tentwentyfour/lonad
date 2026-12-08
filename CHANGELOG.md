# Changelog

All notable changes to lonad are listed in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-12-07

This version is a complete rewrite, with breaking changes throughout. [MIGRATION.md](MIGRATION.md) shows you what to use instead of every 0.3 API.

### Added

- `Result<T, E>` now has a type for its error. The error types are combined when you chain with `flatMap`, `and` and `zip`.
- `flatMap` on a Result takes an optional second function, which replaces the error of the Result returned by the callback, and only that error. This lets you keep one line per step, where 0.3 needed `abortOnErrorWith`.
- Errors keep their literal types without `as const`. This works in `err`, and in every callback or argument that returns an error (`filter`, `mapErr`, `catchDefect`, `okOr`, `okOrElse` and the error functions of `try`, `fromPromise` and `fromNullable`).
- A value or an error typed `any` becomes `unknown` as soon as it enters a Result or an Optional, so you have to narrow it before you use it.
- A new `Defect` variant. If a callback throws or a promise rejects, you get a `Defect` that holds the original cause. A Result chain will never throw, and an `AsyncResult` will never reject.
- Automatic async. As soon as a callback returns a promise, a Result chain becomes an `AsyncResult`, which can be awaited.
- New Result methods: `and`, `zip`, `orElse`, `recoverIf`, `recoverDefect`, `catchDefect`, `tapDefect`, `isOkAnd`, `isErrAnd`, `unwrapErr`, `toAsync`, `toJSON` and iteration.
- New Result statics: `Result.fromNullable`, `Result.all` (for a tuple or a record), `Result.any`, `Result.validate`, `Result.partition` and `Result.fromJSON`. `Result.validate` gives you every error at once instead of the first one, by key for a record.
- New Optional methods: `orElse`, `and`, `zip`, `xor`, `okOr`, `okOrElse`, `isSomeAnd`, `toNullable`, `toUndefined`, `toJSON` and iteration.
- New Optional statics: `Optional.from`, `Optional.fromResult`, `Optional.values` and `Optional.fromJSON`. `Optional.all` now also takes a record.
- Result methods accept Optionals, where `None` becomes an `Err` with a `NoneError`. Optional methods accept Results, where an `Err` becomes `None` and a `Defect` throws its cause, so a bug stays a crash.
- `UnwrapError`, `NoneError` and `isNoneError`.
- Named exports for `ok`, `err`, `some`, `none` and `from`.
- `ok` takes the error type as an optional second type argument: `ok<number, 'not found'>(1)`.
- A function that returns `ok` in one branch and `err` in another doesn't need a return type: you can chain on what it returns, and the branches are combined into one Result.
- A Result never holds another Result: `map`, `recover`, `recoverIf`, `recoverDefect`, `Result.try` and `Result.fromPromise` flatten a Result that their callback or promise returns. `map` on an Optional flattens a returned Optional the same way.
- `tap` on a Result no longer loses a failed side effect: if the effect returns an `Err` or a `Defect`, the chain continues with it.
- `match` keeps literal return types without `as const`.
- A narrowed `Err` or `Defect` can be returned from a function with another value type, a narrowed `Ok` from one with another error type, and a narrowed `None` from one that returns another Optional.
- `AsyncResult` is a promise, with `catch` and `finally`. You can return one where a `Promise` of a `SyncResult` is expected, and `no-floating-promises` flags one that is never awaited.
- `ok()` without a value gives a `SyncResult<void, never>`.
- `or(other)` on a Result, which replaces an `Err` with another Result, just like `or` on an Optional.
- An array returned as an error keeps its literals, but is no longer readonly, so it can be passed to a function that takes a mutable array.
- `Result.all` and `Optional.all` with a record show the values in the editor, instead of `AllOk<…>` and `AllValues<…>`.
- `isOkAnd`, `isErrAnd` and `isSomeAnd` narrow a `SyncResult` or an `Optional`, just like `isOk`, `isErr` and `isSome`. If they return `false`, the type is left as it is, since the predicate might have failed.
- `toJSON` keeps the name, message and stack of an `Error` held by an `Err`, just like for the cause of a `Defect`, and `Result.fromJSON` turns it back into an `Error`. An `Error` with its own `toJSON` method is left to that method, for an `Err` as well as for a `Defect`.
- `unwrap` on a Result takes an optional message, like `unwrap` on an Optional. Without one, the message of the `UnwrapError` describes the error, and `unwrapErr` describes the value.
- `Result.all`, `Result.any` and `Result.partition` keep the types of a `.then((value) => ok(value))` written directly inside the collection.
- Two copies of lonad in one project recognise each other's values.
- `filter` with a type guard to `any[]`, like `Array.isArray`, narrows to the arrays in the value type, or to `unknown[]`, instead of letting `any` in.
- A callback that returns a plain value in one branch and a Result in another is typed like what it gives you: the Result is flattened, and its error is added. This works in `map`, `tap`, `recover`, `recoverIf`, `recoverDefect`, `Result.try` and `Result.fromPromise`, and the same goes for an Optional in `map` on an Optional.
- `filter` and `reject` on a Result await an `onReject` that returns a promise, like every other error function.
- `Result.all`, `Result.any`, `Optional.all` and `Optional.first` stop at the first member that decides the outcome, in member order. `Result.all` and `Result.any` no longer wait for the members after it, and a rejection after that point is ignored.
- A Result chain that is sync or async depending on its callback shows as `Result<T, E>` in the editor, instead of a union of both kinds.
- A declaration file can name every type that lonad gives you, so an exported value or function no longer needs a type annotation when `declaration` is on.
- The error function of `flatMap` can be passed by name, like `flatMap((body) => parse(body), toApiError)`, even when the callback before it has a parameter without a type.

### Changed

- Lonad is now ESM only and requires Node 22.12 or later. It is built with TypeScript 7.1 and has no runtime dependencies.
- `Aborted` has been replaced by `Defect`, which no longer counts as an error. `isErr()`, `tapErr` and the recovery methods skip it.
- Only `undefined` is a missing value, and `null` is a value like any other. Wherever a value enters an Optional (`some`, `from`, `Optional.when`, `map`, `prop`), `undefined` gives `None` and `null` gives `Some(null)`. `nullableMap` and `nullableProperty` are now simply `map` and `prop`.
- The callback of `flatMap` must return a Result or an Optional.
- The type of a Result you can read right away is `SyncResult<T, E>`, as in 0.3. `Result<T, E>` is still either a `SyncResult` or an `AsyncResult`, and every method on it gives you back the same kind it was called on.
- `reject` on a Result requires an error, just like `filter`. On both Result and Optional, a type guard passed to `reject` removes its type from the value type.
- The type guards are now methods: `isOk()`, `isErr()`, `isDefect()`, `isSome()` and `isNone()`.
- `Result.isResult` now also recognizes an `AsyncResult`.
- An Optional can no longer hold a promise. Passing a promise to `from` or `Optional.when`, or returning one from a callback, now throws a `TypeError`. In 0.3 this returned a `Some` holding the promise. `map`, `tap`, `prop`, `from` and `Optional.when` return a `PromiseInOptional` type in that case, and all other methods do not accept a promise.
- `match` takes lower-case handlers, and all of them are required: `{ ok, err, defect }` and `{ some, none }`.
- `Result.fromPromise` gives you a `Defect` when the promise rejects, unless you pass an error function.
- `Optional.or` only takes an Optional. For the function form, use `orElse`.
- `Optional.when` takes a boolean condition. If you pass a function as the value, it is only called when the condition is `true`. Just like with `from`, `undefined` becomes `None`.
- Renamed: `mapError` to `mapErr`, `tapError` to `tapErr`, `recoverWhen` to `recoverIf`, `get` to `unwrap`, `getOrElse` to `unwrapOr` / `unwrapOrElse`, `satisfies` to `isOkAnd` / `isSomeAnd`, `nullableMap` and `nullableProperty` to `map` and `prop`, `property` to `prop`, `fromNullable` to `from`, `Result.expect` to `Result.fromNullable`, `fromParsedJson` to `fromJSON`, `asynchronous` to `toAsync`, `Result.Ok` / `Error` to `Result.ok` / `err`, and `Optional.Some` / `None` to `Optional.some` / `none`.

### Removed

- The curried statics, such as `Optional.map(fn)`, as well as the `Optional.isSome` and `Optional.isNone` statics.
- `transform`, `replace`, `valueEquals`, `property` on a Result, `expectProperty`, `expectMap`, `optionalProperty` and the `recover` method of Optional.
- `abortOnError` and `abortOnErrorWith`. Give each step its own error instead, with the error argument of `fromNullable` and `filter`, or the second argument of `flatMap`.
- `Result.Aborted`, `Result.Pending`, `Result.expect`, `Result.tryAsync`, `Result.when` and `toPromise()`. To get the Result of an async chain, simply `await` it.
- `toOptional()`. Use `Optional.fromResult` instead.
- The CommonJS build and the browser bundle.
