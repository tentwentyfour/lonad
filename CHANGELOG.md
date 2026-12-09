# Changelog

All notable changes to lonad are listed in this file. The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and the versions follow [Semantic Versioning](https://semver.org/).

## 1.0.0 - 2026-12-07

This version is a complete rewrite with breaking changes throughout. [MIGRATION.md](MIGRATION.md) lists what to use instead of every 0.3 API.

### Added

- `Result<T, E>` now has a type for its error. The error types are combined when chaining with `flatMap`, `and` and `zip`.
- `flatMap` on a Result takes an optional second function. It replaces the error of the Result returned by the callback, and only that error. This keeps one line per step, where 0.3 needed `abortOnErrorWith`.
- Errors keep their literal types without `as const`. This works in `err`, and in every callback or argument that returns an error (`filter`, `mapErr`, `catchDefect`, `okOr`, `okOrElse` and the error functions of `try`, `fromPromise` and `fromNullable`).
- A value or an error typed `any` becomes `unknown` inside a Result or an Optional. It has to be narrowed before it can be used.
- A new `Defect` variant. If a callback throws or a promise rejects, the chain returns a `Defect` that holds the original cause. A Result chain never throws, and awaiting an `AsyncResult` never rejects.
- New Result methods: `or`, `and`, `zip`, `orElse`, `recoverDefect`, `catchDefect`, `tapDefect`, `isErrAnd`, `unwrapErr`, `toJSON` and iteration.
- New Result statics: `Result.all` (for a tuple or a record), `Result.any`, `Result.validate`, `Result.partition` and `Result.fromJSON`. `Result.validate` returns all errors at once instead of the first one, by key for a record.
- New Optional methods: `orElse`, `and`, `zip`, `xor`, `okOr`, `okOrElse`, `toNullable`, `toUndefined`, `toJSON` and iteration.
- New Optional static: `Optional.fromResult`. `Optional.all` now also takes a record.
- Optional methods accept Results. An `Err` becomes `None`, and a `Defect` throws its cause.
- `UnwrapError`, `NoneError` and `isNoneError`.
- Named exports for `ok`, `err`, `some`, `none` and `from`.
- `ok` takes the error type as an optional second type argument: `ok<number, 'not found'>(1)`.
- A function that returns `ok` in one branch and `err` in another does not need a return type. Its return value can be chained, and the branches are combined into one Result.
- `map`, `recover`, `recoverIf`, `recoverDefect`, `Result.try` and `Result.fromPromise` flatten a Result returned by their callback or promise. `map` on an Optional flattens a returned Optional in the same way.
- `tap` on a Result no longer loses a failed side effect. If the side effect returns an `Err` or a `Defect`, the chain continues with it.
- `match` keeps literal return types without `as const`.
- A narrowed `Err` or `Defect` can be returned from a function with another value type. The same applies to a narrowed `Ok` with another error type, and to a narrowed `None` with another Optional type.
- An `AsyncResult` can be awaited directly, and returns the `SyncResult`. It behaves like a promise, with `then`, `catch` and `finally`. It can be returned where a `Promise` of a `SyncResult` is expected, and `no-floating-promises` reports one that is never awaited.
- `ok()` without a value returns a `SyncResult<void, never>`.
- An array returned as an error keeps its literals, but is no longer readonly. It can be passed to a function that takes a mutable array.
- `Result.all` and `Optional.all` with a record show the values in the editor, instead of `AllOk<…>` and `AllValues<…>`.
- `isOkAnd`, `isErrAnd` and `isSomeAnd` narrow a `SyncResult` or an `Optional`, just like `isOk`, `isErr` and `isSome`. If they return `false`, the type is not changed.
- `toJSON` keeps the name, message and stack of an `Error` held by an `Err`, just like for the cause of a `Defect`. `Result.fromJSON` turns it back into an `Error`. An `Error` with its own `toJSON` method is serialized by that method.
- `unwrap` on a Result takes an optional message, like `unwrap` on an Optional. Without a message, the `UnwrapError` describes the error. `unwrapErr` describes the value.
- `Result.all`, `Result.any` and `Result.partition` keep the types of a `.then((value) => ok(value))` written directly inside the collection.
- Two copies of lonad in one project recognize each other's values.
- `filter` with a type guard to `any[]`, like `Array.isArray`, narrows to the arrays in the value type, or to `unknown[]`.
- A callback that returns a plain value in one branch and a Result in another is typed correctly. The Result is flattened, and its error is added. This works in `map`, `tap`, `recover`, `recoverIf`, `recoverDefect`, `Result.try` and `Result.fromPromise`. The same applies to an Optional returned in `map` on an Optional.
- `filter` and `reject` on a Result await an `onReject` that returns a promise, like every other error function.
- `Result.all`, `Result.any`, `Optional.all` and `Optional.first` stop at the first member that decides the outcome, in member order. `Result.all` and `Result.any` no longer wait for the members after it, and a later rejection is ignored.
- A Result chain that is sync or async depending on its callback shows as `Result<T, E>` in the editor, instead of a union of both kinds.
- A declaration file can name every type that lonad returns. An exported value or function no longer needs a type annotation when `declaration` is on.
- The error function of `flatMap` can be passed by name, like `flatMap((body) => parse(body), toApiError)`, even when the callback before it has a parameter without a type.

### Changed

- Lonad is now ESM only and requires Node 22.12 or later. It is built with TypeScript 7.1.
- `Aborted` has been replaced by `Defect`, which no longer counts as an error. `isErr()`, `tapErr` and the recovery methods skip it.
- Only `undefined` is a missing value, and `null` is a value like any other. Whenever a value enters an Optional (`some`, `from`, `Optional.when`, `map`, `prop`), `undefined` results in `None` and `null` in `Some(null)`. `nullableMap` and `nullableProperty` become `map` and `prop`, which keep `null`.
- The callback of `flatMap` must return a Result or an Optional.
- `reject` on a Result requires an error, just like `filter`. On both Result and Optional, a type guard passed to `reject` removes its type from the value type.
- The type guards are now methods: `isOk()`, `isErr()`, `isDefect()`, `isSome()` and `isNone()`.
- A Result method that receives `None` returns an `Err` with a `NoneError`, instead of an `Err` with `undefined`.
- `Optional.values` returns a plain array instead of a `Some` holding an array.
- `toOptional()` has been replaced by `Optional.fromResult`. A `Defect` throws its cause instead of returning `None`.
- Optionals are serialized in a new format. `Optional.fromJSON` cannot read JSON written by 0.3.
- `unwrap` throws an `UnwrapError` for an `Err` instead of the error itself.
- Passing a promise to `from` or `Optional.when`, or returning one from the callback of a method that returns an Optional, now throws a `TypeError`. In 0.3 this returned a `Some` holding the promise. `map`, `tap`, `prop`, `from` and `Optional.when` return a `PromiseInOptional` type in that case, and the other methods that return an Optional do not accept a promise.
- `match` takes lower-case handlers, and all of them are required: `{ ok, err, defect }` and `{ some, none }`.
- `Result.fromPromise` returns a `Defect` when the promise rejects, unless an error function is passed.
- `Optional.or` only takes an Optional. For the function form, use `orElse`.
- `Optional.when` takes a boolean condition. A function passed as the value is only called when the condition is `true`. Just like with `from`, `undefined` becomes `None`.
- Renamed: `mapError` to `mapErr`, `tapError` to `tapErr`, `recoverWhen` to `recoverIf`, `get` to `unwrap`, `getOrElse` to `unwrapOr` / `unwrapOrElse`, `satisfies` to `isOkAnd` / `isSomeAnd`, `nullableMap` and `nullableProperty` to `map` and `prop`, `property` to `prop`, `fromNullable` to `from`, `Result.expect` to `Result.fromNullable`, `fromParsedJson` to `fromJSON`, `asynchronous` to `toAsync`, `Result.Ok` / `Error` to `Result.ok` / `err`, and `Optional.Some` / `None` to `Optional.some` / `none`.

### Removed

- The curried statics, such as `Optional.map(fn)`, and the `Optional.isSome` and `Optional.isNone` statics.
- `transform`, `replace`, `valueEquals`, `property` on a Result, `expectProperty`, `expectMap`, `optionalProperty` and the `recover` method of Optional.
- `abortOnError` and `abortOnErrorWith`. Give each step its own error instead, with the error argument of `fromNullable` and `filter`, or the second argument of `flatMap`.
- `Result.Aborted`, `Result.Pending`, `Result.tryAsync`, `Result.when` and `toPromise()`. To get the Result of an async chain, `await` it.
- `Result.isSyncResult`, `Result.isAsyncResult` and the `isPending` property.
- The `SyncResult` and `AsyncResult` classes. They are now only types.
- The CommonJS build and the browser bundle.
