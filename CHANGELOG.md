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
- Automatic async. As soon as a callback returns a promise, the chain becomes an `AsyncResult` or an `AsyncOptional`, and every value can be awaited.
- `AsyncOptional`, which has the same methods as `Optional`. Like `Result`, an `Optional<T>` is now either a `SyncOptional<T>` or an `AsyncOptional<T>`.
- New Result methods: `and`, `zip`, `orElse`, `recoverIf`, `recoverDefect`, `catchDefect`, `tapDefect`, `isOkAnd`, `isErrAnd`, `unwrapErr`, `toAsync`, `toJSON` and iteration.
- New Result statics: `Result.fromNullable`, `Result.all` (for a tuple or a record), `Result.any`, `Result.partition` and `Result.fromJSON`.
- New Optional methods: `mapNullable`, `prop`, `orElse`, `and`, `zip`, `xor`, `okOr`, `okOrElse`, `isSomeAnd`, `toNullable`, `toUndefined`, `toAsync`, `toJSON` and iteration.
- New Optional statics: `Optional.from`, `Optional.fromResult`, `Optional.values` and `Optional.fromJSON`. `Optional.all` now also takes a record.
- Result methods accept Optionals, where `None` becomes an `Err` with a `NoneError`. Optional methods accept Results, where an `Err` or a `Defect` becomes `None`.
- `UnwrapError`, `NoneError` and `isNoneError`.
- Named exports for `ok`, `err`, `some`, `none` and `from`.
- `ok` takes the error type as an optional second type argument: `ok<number, 'not found'>(1)`.
- A function that returns `ok` in one branch and `err` in another doesn't need a return type: you can chain on what it returns, and the branches are combined into one Result.

### Changed

- Lonad is now ESM only and requires Node 22.12 or later. It is built with TypeScript 7.1 and has no runtime dependencies.
- `Aborted` has been replaced by `Defect`, which no longer counts as an error. `isErr()`, `tapErr` and the recovery methods skip it.
- `map` on an Optional keeps `null` and `undefined`. Only `from`, `mapNullable` and `prop` turn them into `None`, and `some(undefined)` is a `Some`.
- The callback of `flatMap` must return a Result or an Optional.
- The type of a Result you can read right away is `SyncResult<T, E>`, as in 0.3. `Result<T, E>` is still either a `SyncResult` or an `AsyncResult`, and every method on it gives you back the same kind it was called on.
- `reject` on a Result requires an error, just like `filter`. On both Result and Optional, a type guard passed to `reject` removes its type from the value type.
- The type guards are now methods: `isOk()`, `isErr()`, `isDefect()`, `isSome()` and `isNone()`.
- `Result.isResult` and `Optional.isOptional` now also recognize an `AsyncResult` and an `AsyncOptional`.
- `match` takes lower-case handlers, and all of them are required: `{ ok, err, defect }` and `{ some, none }`.
- `Result.fromPromise` gives you a `Defect` when the promise rejects, unless you pass an error function.
- `Optional.or` only takes an Optional. For the function form, use `orElse`.
- `Optional.when` takes a boolean condition. If you pass a function as the value, it is only called when the condition is `true`.
- Renamed: `mapError` to `mapErr`, `tapError` to `tapErr`, `recoverWhen` to `recoverIf`, `get` to `unwrap`, `getOrElse` to `unwrapOr` / `unwrapOrElse`, `satisfies` to `isOkAnd` / `isSomeAnd`, `nullableMap` to `mapNullable`, `nullableProperty` to `prop`, `fromNullable` to `from`, `fromParsedJson` to `fromJSON`, `asynchronous` to `toAsync`, `Result.Ok` / `Error` to `Result.ok` / `err`, and `Optional.Some` / `None` to `Optional.some` / `none`.

### Removed

- The curried statics, such as `Optional.map(fn)`, as well as the `Optional.isSome` and `Optional.isNone` statics.
- `transform`, `replace`, `valueEquals`, `property`, `expectProperty`, `expectMap`, `optionalProperty` and the `recover` method of Optional.
- `abortOnError` and `abortOnErrorWith`. Give each step its own error instead, with the error argument of `fromNullable` and `filter`, or the second argument of `flatMap`.
- `Result.Aborted`, `Result.Pending`, `Result.expect`, `Result.tryAsync`, `Result.when` and `toPromise()`. To get the Result of an async chain, simply `await` it.
- `toOptional()`. Use `Optional.fromResult` instead.
- The CommonJS build and the browser bundle.
